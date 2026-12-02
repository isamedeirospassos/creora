import { Crown, LogOut, Menu, X } from 'lucide-react'
import * as React from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo } from '@/components/brand/Logo'
import { Header } from '@/components/layout/Header'
import { OnboardingModal } from '@/components/onboarding/OnboardingModal'
import { NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { cn } from '@/lib/utils'

export function AppLayout() {
  const { signOut } = useAuth()
  const { canUse, effectivePlanName, subscription, trialDaysRemaining } =
    useSubscription()
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false)

  const primaryMobileItems = NAV_ITEMS.filter((item) => item.mobilePrimary)
  const secondaryMobileItems = NAV_ITEMS.filter((item) => !item.mobilePrimary)

  return (
    <div className="flex min-h-screen bg-creora-bg text-creora-text">
      {/* Menu Lateral Desktop */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-40 lg:flex lg:w-64 lg:flex-col border-r border-creora-border bg-white">
        <div className="flex h-16 shrink-0 items-center px-6 border-b border-creora-border">
          <Logo size="md" />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 py-5">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-creora-lilac-light text-creora-purple font-semibold'
                    : 'text-creora-muted hover:bg-creora-bg hover:text-creora-text'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={cn(
                      'h-[18px] w-[18px] shrink-0 stroke-[1.8]',
                      isActive
                        ? 'text-creora-purple'
                        : 'text-creora-muted group-hover:text-creora-text'
                    )}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.path === '/contratos' && !canUse('contracts') && (
                    <span className="rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                      Pro
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-1.5 border-t border-creora-border p-3.5">
          <Link
            to="/meu-plano"
            className="flex items-center justify-between gap-2 rounded-xl border border-creora-border bg-creora-bg/70 px-3 py-2 text-xs transition-colors hover:border-creora-purple/40 hover:bg-creora-lilac-light/30"
          >
            <span className="flex items-center gap-2 font-medium text-creora-text">
              <Crown className="h-3.5 w-3.5 text-creora-purple" />
              {effectivePlanName}
            </span>
            <span className="rounded-full bg-creora-lilac-light px-2 py-0.5 text-[10px] font-semibold text-creora-purple">
              {subscription?.status === 'trialing'
                ? `${trialDaysRemaining}d teste`
                : 'Plano'}
            </span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              await signOut()
              toast.success('Sessão encerrada.')
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-creora-muted transition-colors hover:bg-status-danger-bg/60 hover:text-status-danger-text cursor-pointer"
          >
            <LogOut className="h-[18px] w-[18px] stroke-[1.8]" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <Header />

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-5 py-6 pb-28 sm:px-8 sm:py-8 lg:px-10 lg:pb-12">
          <Outlet />
        </main>
      </div>

      {/* Navegação Inferior Mobile */}
      <nav
        aria-label="Navegação móvel principal"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-creora-border bg-white/95 px-2 backdrop-blur-md lg:hidden"
      >
        {primaryMobileItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={() => setMobileDrawerOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors',
                isActive ? 'text-creora-purple' : 'text-creora-muted'
              )
            }
          >
            <item.icon className="h-5 w-5 stroke-[1.8]" />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium text-creora-muted hover:text-creora-text cursor-pointer"
        >
          <Menu className="h-5 w-5 stroke-[1.8]" />
          <span>Mais</span>
        </button>
      </nav>

      {/* Menu Complementar Mobile */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#302B35]/35 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 flex w-72 flex-col bg-white shadow-xl border-l border-creora-border">
            <div className="flex h-16 items-center justify-between border-b border-creora-border px-5">
              <Logo size="sm" />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Fechar menu"
                className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-3.5">
              <p className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-creora-muted">
                Demais módulos
              </p>
              {secondaryMobileItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      isActive
                        ? 'bg-creora-lilac-light text-creora-purple font-semibold'
                        : 'text-creora-text hover:bg-creora-bg'
                    )
                  }
                >
                  <item.icon className="h-4 w-4 text-creora-purple" />
                  <span className="flex-1">{item.label}</span>
                  {item.path === '/contratos' && !canUse('contracts') && (
                    <span className="rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                      Pro
                    </span>
                  )}
                </NavLink>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-creora-border p-3.5">
              <Link
                to="/meu-plano"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex items-center justify-between gap-2 rounded-xl border border-creora-border bg-creora-bg/70 px-3 py-2 text-xs font-medium text-creora-text"
              >
                <span className="flex items-center gap-2">
                  <Crown className="h-3.5 w-3.5 text-creora-purple" />
                  Meu plano ({effectivePlanName})
                </span>
                <span className="text-[11px] text-creora-purple">Gerenciar</span>
              </Link>

              <button
                type="button"
                onClick={async () => {
                  setMobileDrawerOpen(false)
                  await signOut()
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-status-danger-text hover:bg-status-danger-bg/60"
              >
                <LogOut className="h-4 w-4" />
                <span>Sair da conta</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Onboarding para Novas Criadoras */}
      <OnboardingModal />
    </div>
  )
}
