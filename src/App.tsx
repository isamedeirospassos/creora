import * as React from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppLayout } from '@/components/layout/AppLayout'
import { FullScreenLoader, Spinner } from '@/components/ui/Spinner'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { SubscriptionProvider } from '@/contexts/SubscriptionContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { SetupGuidePage } from '@/pages/SetupGuidePage'

const LoginPage = React.lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const RegisterPage = React.lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
)
const ForgotPasswordPage = React.lazy(() =>
  import('@/pages/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  }))
)
const ResetPasswordPage = React.lazy(() =>
  import('@/pages/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  }))
)
const AuthCallbackPage = React.lazy(() =>
  import('@/pages/auth/AuthCallbackPage').then((m) => ({
    default: m.AuthCallbackPage,
  }))
)
const DashboardPage = React.lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const BrandsListPage = React.lazy(() =>
  import('@/pages/brands/BrandsListPage').then((m) => ({
    default: m.BrandsListPage,
  }))
)
const BrandDetailsPage = React.lazy(() =>
  import('@/pages/brands/BrandDetailsPage').then((m) => ({
    default: m.BrandDetailsPage,
  }))
)
const CampaignsPage = React.lazy(() =>
  import('@/pages/campaigns/CampaignsPage').then((m) => ({
    default: m.CampaignsPage,
  }))
)
const CampaignDetailsPage = React.lazy(() =>
  import('@/pages/campaigns/CampaignDetailsPage').then((m) => ({
    default: m.CampaignDetailsPage,
  }))
)
const AgendaPage = React.lazy(() =>
  import('@/pages/agenda/AgendaPage').then((m) => ({ default: m.AgendaPage }))
)
const FinancePage = React.lazy(() =>
  import('@/pages/finance/FinancePage').then((m) => ({ default: m.FinancePage }))
)
const ProductsPage = React.lazy(() =>
  import('@/pages/products/ProductsPage').then((m) => ({
    default: m.ProductsPage,
  }))
)
const IdeasScriptsPage = React.lazy(() =>
  import('@/pages/creative/IdeasScriptsPage').then((m) => ({
    default: m.IdeasScriptsPage,
  }))
)
const ContractsPage = React.lazy(() =>
  import('@/pages/contracts/ContractsPage').then((m) => ({
    default: m.ContractsPage,
  }))
)
const ReportsPage = React.lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({
    default: m.ReportsPage,
  }))
)
const SettingsPage = React.lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
)
const PlansComparisonPage = React.lazy(() =>
  import('@/pages/subscription/PlansComparisonPage').then((m) => ({
    default: m.PlansComparisonPage,
  }))
)
const MyPlanPage = React.lazy(() =>
  import('@/pages/subscription/MyPlanPage').then((m) => ({
    default: m.MyPlanPage,
  }))
)

function ProtectedGuard() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <FullScreenLoader />
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}

function PublicOnlyGuard() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <FullScreenLoader />
  if (session) return <Navigate to="/" replace />
  return <Outlet />
}

function PlansRouteWrapper() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <FullScreenLoader />
  if (session) {
    return <AppLayout />
  }
  return <Outlet />
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <>
        <SetupGuidePage />
        <Toaster position="top-right" richColors />
      </>
    )
  }

  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <SubscriptionProvider>
          <React.Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-creora-bg">
                <Spinner className="h-6 w-6" />
              </div>
            }
          >
            <Routes>
              {/* Rotas públicas de autenticação */}
              <Route element={<PublicOnlyGuard />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/cadastro" element={<RegisterPage />} />
                <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
              </Route>

              {/* Página pública de comparação de planos (também funciona logada dentro do layout) */}
              <Route element={<PlansRouteWrapper />}>
                <Route path="/planos" element={<PlansComparisonPage />} />
              </Route>

              {/* Callback OAuth (Google) e Redefinição de senha */}
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/redefinir-senha" element={<ResetPasswordPage />} />

              {/* Rotas autenticadas da CREORA */}
              <Route element={<ProtectedGuard />}>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="/marcas" element={<BrandsListPage />} />
                  <Route path="/marcas/:id" element={<BrandDetailsPage />} />
                  <Route path="/campanhas" element={<CampaignsPage />} />
                  <Route path="/campanhas/:id" element={<CampaignDetailsPage />} />
                  <Route path="/agenda" element={<AgendaPage />} />
                  <Route path="/financeiro" element={<FinancePage />} />
                  <Route path="/produtos" element={<ProductsPage />} />
                  <Route path="/ideias" element={<IdeasScriptsPage />} />
                  <Route path="/contratos" element={<ContractsPage />} />
                  <Route path="/relatorios" element={<ReportsPage />} />
                  <Route path="/configuracoes" element={<SettingsPage />} />
                  <Route path="/meu-plano" element={<MyPlanPage />} />
                </Route>
              </Route>

              {/* Fallback seguro */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </React.Suspense>
        </SubscriptionProvider>
      </BrowserRouter>

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            borderRadius: '14px',
            border: '1px solid #EAE5EE',
            fontFamily: 'Inter, sans-serif',
          },
        }}
      />
    </AuthProvider>
  )
}
