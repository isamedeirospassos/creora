import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Clock,
  Gift,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import * as React from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { ExpenseFormModal } from '@/components/finance/ExpenseFormModal'
import { PartialPaymentModal } from '@/components/finance/PartialPaymentModal'
import { PaymentFormModal } from '@/components/finance/PaymentFormModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatCurrency, formatDate, getSaoPauloTodayISO } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import {
  computeFinanceMetrics,
  deleteExpense,
  deletePayment,
  type FinancePeriodPreset,
  listExpenses,
  listPayments,
} from '@/services/financeService'
import {
  type Brand,
  type Expense,
  EXPENSE_CATEGORY_LABELS,
  type Payment,
  PAYMENT_CATEGORY_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONE,
  type PaymentStatus,
} from '@/types/database'

const PERIOD_OPTIONS: Array<{ value: FinancePeriodPreset; label: string }> = [
  { value: 'current_month', label: 'Mês atual' },
  { value: 'last_3_months', label: 'Últimos 3 meses' },
  { value: 'last_6_months', label: 'Últimos 6 meses' },
  { value: 'current_year', label: 'Ano atual' },
  { value: 'all', label: 'Todo o período' },
]

export function FinancePage() {
  const { user } = useAuth()
  const { canUse, effectivePlanName } = useSubscription()
  const hasFinanceFull = canUse('finance_full')
  const todayISO = getSaoPauloTodayISO()

  const [payments, setPayments] = React.useState<Payment[]>([])
  const [expenses, setExpenses] = React.useState<Expense[]>([])
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])
  const [brands, setBrands] = React.useState<Brand[]>([])

  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [period, setPeriod] = React.useState<FinancePeriodPreset>('last_6_months')
  const [activeTab, setActiveTab] = React.useState<'receitas' | 'despesas'>('receitas')
  const [searchTerm, setSearchTerm] = React.useState('')
  const [brandFilter, setBrandFilter] = React.useState('all')
  const [statusFilter, setStatusFilter] = React.useState('all')

  // Modais
  const [paymentFormOpen, setPaymentFormOpen] = React.useState(false)
  const [editingPayment, setEditingPayment] = React.useState<Payment | null>(null)
  const [partialPaymentTarget, setPartialPaymentTarget] =
    React.useState<Payment | null>(null)
  const [deletingPayment, setDeletingPayment] = React.useState<Payment | null>(null)
  const [isDeletingPayment, setIsDeletingPayment] = React.useState(false)

  const [expenseFormOpen, setExpenseFormOpen] = React.useState(false)
  const [editingExpense, setEditingExpense] = React.useState<Expense | null>(null)
  const [deletingExpense, setDeletingExpense] = React.useState<Expense | null>(null)
  const [isDeletingExpense, setIsDeletingExpense] = React.useState(false)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [payData, expData, campData, brandData] = await Promise.all([
        listPayments(),
        listExpenses(),
        listCampaigns(),
        listBrands(),
      ])
      setPayments(payData)
      setExpenses(expData)
      setCampaigns(campData)
      setBrands(brandData)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar dados financeiros.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const metrics = React.useMemo(
    () =>
      computeFinanceMetrics({
        payments,
        expenses,
        campaigns,
        period,
        todayISO,
      }),
    [payments, expenses, campaigns, period, todayISO]
  )

  const filteredPayments = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return payments.filter((p) => {
      const effectiveStatus: PaymentStatus =
        p.status !== 'received' && p.expected_date < todayISO
          ? 'overdue'
          : p.status

      if (brandFilter !== 'all' && p.brand_id !== brandFilter) return false
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false
      if (q) {
        const hay = `${p.description} ${p.brands?.name ?? ''} ${p.campaigns?.name ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [payments, brandFilter, statusFilter, searchTerm, todayISO])

  const filteredExpenses = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return expenses.filter((e) => {
      if (!q) return true
      return `${e.description} ${EXPENSE_CATEGORY_LABELS[e.category]}`
        .toLowerCase()
        .includes(q)
    })
  }, [expenses, searchTerm])

  const handleConfirmDeletePayment = async () => {
    if (!user || !deletingPayment) return
    setIsDeletingPayment(true)
    try {
      await deletePayment(user.id, deletingPayment.id)
      setPayments((prev) => prev.filter((p) => p.id !== deletingPayment.id))
      toast.success('Receita excluída.')
      setDeletingPayment(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir receita.')
    } finally {
      setIsDeletingPayment(false)
    }
  }

  const handleConfirmDeleteExpense = async () => {
    if (!user || !deletingExpense) return
    setIsDeletingExpense(true)
    try {
      await deleteExpense(user.id, deletingExpense.id)
      setExpenses((prev) => prev.filter((e) => e.id !== deletingExpense.id))
      toast.success('Despesa excluída.')
      setDeletingExpense(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir despesa.')
    } finally {
      setIsDeletingExpense(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho e ações */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Financeiro UGC
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Controle receitas, parcelas, recebimentos parciais e despesas mantendo permutas separadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <Select
              aria-label="Filtrar período financeiro"
              value={period}
              onChange={(e) => setPeriod(e.target.value as FinancePeriodPreset)}
              options={PERIOD_OPTIONS}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingExpense(null)
              setExpenseFormOpen(true)
            }}
          >
            <ArrowDownRight className="h-4 w-4 text-status-danger-text" />
            Nova despesa
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingPayment(null)
              setPaymentFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Nova receita
          </Button>
        </div>
      </div>

      {!hasFinanceFull && (
        <PlanNoticeBanner
          tone="info"
          badge={effectivePlanName}
          title="Você está usando o controle financeiro básico do plano Free"
          description="No plano Creator você desbloqueia controle financeiro completo, gestão dedicada de permutas e histórico avançado de recebimentos."
          actionLabel="Ver plano Creator"
          actionTo="/meu-plano?upgrade=creator"
        />
      )}

      {isLoading ? (
        <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Calculando indicadores financeiros...</p>
        </div>
      ) : errorMessage ? (
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <AlertCircle className="mx-auto h-6 w-6 text-status-danger-text" />
            <p className="text-sm font-medium text-creora-text">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Indicadores Principais */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardContent className="p-5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Faturamento do mês
                  </p>
                  <p className="mt-1 font-heading text-xl font-semibold text-creora-text">
                    {formatCurrency(metrics.monthlyRevenueReceived)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Recebido no mês atual
                  </p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-status-success-bg text-status-success-text">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Total recebido
                  </p>
                  <p className="mt-1 font-heading text-xl font-semibold text-creora-text">
                    {formatCurrency(metrics.totalReceived)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    No período selecionado
                  </p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                  <Banknote className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Total a receber
                  </p>
                  <p className="mt-1 font-heading text-xl font-semibold text-creora-text">
                    {formatCurrency(metrics.totalReceivable)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Saldo em aberto
                  </p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-status-warning-bg text-status-warning-text">
                  <Clock className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Despesas
                  </p>
                  <p className="mt-1 font-heading text-xl font-semibold text-creora-text">
                    {formatCurrency(metrics.totalExpenses)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    No período selecionado
                  </p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-status-danger-bg text-status-danger-text">
                  <Receipt className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Resultado operacional
                  </p>
                  <p
                    className={cn(
                      'mt-1 font-heading text-xl font-semibold',
                      metrics.operatingResult >= 0
                        ? 'text-status-success-text'
                        : 'text-status-danger-text'
                    )}
                  >
                    {formatCurrency(metrics.operatingResult)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Recebido − Despesas
                  </p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-status-info-bg text-status-info-text">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Destaque separado de Permutas (regra explícita de não somar ao dinheiro recebido) */}
          {metrics.totalBarterEstimated > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-creora-lilac/60 bg-creora-lilac-light/30 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <Gift className="h-5 w-5 shrink-0 text-creora-purple" />
                <div>
                  <p className="text-sm font-semibold text-creora-text">
                    Valor estimado em permutas: {formatCurrency(metrics.totalBarterEstimated)}
                  </p>
                  <p className="text-xs text-creora-muted">
                    Contabilizado separadamente — não somado ao faturamento ou saldo em caixa.
                  </p>
                </div>
              </div>
              <Badge variant="purple">Permutas isoladas</Badge>
            </div>
          )}

          {/* Gráficos Financeiros: Comparativo mensal + Receita por Marca e Parceria */}
          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Comparação entre meses</CardTitle>
                <CardDescription>
                  Receitas recebidas, valores a receber e despesas nos últimos 6 meses
                </CardDescription>
              </CardHeader>
              <CardContent>
                {payments.length === 0 && expenses.length === 0 ? (
                  <EmptyState
                    compact
                    icon={TrendingUp}
                    title="Sem dados para comparar ainda"
                    description="Cadastre sua primeira receita ou despesa para acompanhar o fluxo mensal."
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={metrics.monthlyComparison}
                        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#EAE5EE"
                        />
                        <XAxis
                          dataKey="monthLabel"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#918B98', fontSize: 12 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#918B98', fontSize: 11 }}
                          tickFormatter={(val: number) =>
                            val >= 1000 ? `R$ ${(val / 1000).toFixed(1)}k` : `R$ ${val}`
                          }
                        />
                        <Tooltip
                          formatter={(value) => formatCurrency(Number(value))}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #EAE5EE',
                            backgroundColor: '#FFFFFF',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                        <Bar
                          dataKey="recebido"
                          name="Recebido"
                          fill="#8063A8"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={26}
                        />
                        <Bar
                          dataKey="aReceber"
                          name="A receber"
                          fill="#B9A4D6"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={26}
                        />
                        <Bar
                          dataKey="despesas"
                          name="Despesas"
                          fill="#E69A9A"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={26}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Faturamento por marca</CardTitle>
                  <CardDescription>Recebido no período selecionado</CardDescription>
                </CardHeader>
                <CardContent>
                  {metrics.revenueByBrand.length === 0 ? (
                    <p className="py-4 text-center text-xs text-creora-muted">
                      Nenhuma receita recebida no período.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {metrics.revenueByBrand.map((item) => {
                        const pct =
                          metrics.totalReceived > 0
                            ? Math.round((item.total / metrics.totalReceived) * 100)
                            : 0
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="flex items-center gap-1.5 font-medium text-creora-text truncate">
                                <Building2 className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                                <span className="truncate">{item.name}</span>
                              </span>
                              <span className="font-semibold text-creora-text">
                                {formatCurrency(item.total)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-creora-lilac-light">
                              <div
                                className="h-full rounded-full bg-creora-purple"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Faturamento por tipo de parceria
                  </CardTitle>
                  <CardDescription>Distribuição das receitas monetárias</CardDescription>
                </CardHeader>
                <CardContent>
                  {metrics.revenueByPartnership.length === 0 ? (
                    <p className="py-4 text-center text-xs text-creora-muted">
                      Sem receitas recebidas neste recorte.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {metrics.revenueByPartnership.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between rounded-xl bg-creora-bg/70 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-creora-text">
                            {item.name}
                          </span>
                          <span className="font-semibold text-creora-purple">
                            {formatCurrency(item.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Listagens: Receitas e Despesas */}
          <Card>
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex rounded-xl border border-creora-border bg-creora-bg p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('receitas')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      activeTab === 'receitas'
                        ? 'bg-white text-creora-purple shadow-xs font-semibold'
                        : 'text-creora-muted hover:text-creora-text'
                    )}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Receitas ({payments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('despesas')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      activeTab === 'despesas'
                        ? 'bg-white text-creora-purple shadow-xs font-semibold'
                        : 'text-creora-muted hover:text-creora-text'
                    )}
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Despesas ({expenses.length})
                  </button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3 flex-1 sm:max-w-2xl">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar..."
                      className="h-10 w-full rounded-xl border border-creora-border bg-creora-bg/60 pl-9 pr-8 text-sm placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-creora-muted hover:text-creora-text cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {activeTab === 'receitas' && (
                    <>
                      <Select
                        aria-label="Filtrar por marca"
                        value={brandFilter}
                        onChange={(e) => setBrandFilter(e.target.value)}
                        options={[
                          { value: 'all', label: 'Todas as marcas' },
                          ...brands.map((b) => ({ value: b.id, label: b.name })),
                        ]}
                      />
                      <Select
                        aria-label="Filtrar por status"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        options={[
                          { value: 'all', label: 'Todos os status' },
                          { value: 'pending', label: 'Pendente' },
                          { value: 'partially_received', label: 'Parcialmente recebido' },
                          { value: 'received', label: 'Recebido' },
                          { value: 'overdue', label: 'Atrasado' },
                        ]}
                      />
                    </>
                  )}
                </div>
              </div>

              {activeTab === 'receitas' ? (
                payments.length === 0 ? (
                  <EmptyState
                    compact
                    icon={Wallet}
                    title="Nenhuma receita cadastrada"
                    description="Registre seus cachês, sinais, comissões ou parcelamentos para acompanhar tudo o que entra e o que está a receber."
                    action={
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingPayment(null)
                          setPaymentFormOpen(true)
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        Cadastrar primeira receita
                      </Button>
                    }
                  />
                ) : filteredPayments.length === 0 ? (
                  <EmptyState
                    compact
                    icon={Search}
                    title="Nenhuma receita encontrada"
                    description="Ajuste a busca ou os filtros aplicados."
                  />
                ) : (
                  <div className="divide-y divide-creora-border">
                    {filteredPayments.map((p) => {
                      const effectiveStatus: PaymentStatus =
                        p.status !== 'received' && p.expected_date < todayISO
                          ? 'overdue'
                          : p.status
                      const received = Number(p.amount_received ?? 0)
                      const total = Number(p.amount ?? 0)
                      const remaining = Math.max(0, total - received)

                      return (
                        <div
                          key={p.id}
                          className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-creora-text">
                                {p.description}
                              </p>
                              <Badge variant={PAYMENT_STATUS_TONE[effectiveStatus]}>
                                {PAYMENT_STATUS_LABELS[effectiveStatus]}
                              </Badge>
                              <Badge variant="default">
                                {PAYMENT_CATEGORY_LABELS[p.category]}
                              </Badge>
                            </div>
                            <p className="text-xs text-creora-muted">
                              {p.brands?.name ? `${p.brands.name} • ` : ''}
                              {p.campaigns?.name ? `${p.campaigns.name} • ` : ''}
                              Previsto: {formatDate(p.expected_date)}
                              {p.received_date
                                ? ` • Recebido em: ${formatDate(p.received_date)}`
                                : ''}
                              {p.payment_method ? ` • ${p.payment_method}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-4 lg:justify-end">
                            <div className="text-left lg:text-right">
                              <p className="font-heading text-base font-semibold text-creora-text">
                                {formatCurrency(total)}
                              </p>
                              {effectiveStatus === 'partially_received' && (
                                <p className="text-[11px] text-status-info-text">
                                  Recebido {formatCurrency(received)} • Falta{' '}
                                  {formatCurrency(remaining)}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {effectiveStatus !== 'received' && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setPartialPaymentTarget(p)}
                                >
                                  Registrar recebimento
                                </Button>
                              )}
                              {effectiveStatus === 'received' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setPartialPaymentTarget(p)}
                                >
                                  Histórico
                                </Button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPayment(p)
                                  setPaymentFormOpen(true)
                                }}
                                aria-label={`Editar ${p.description}`}
                                className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingPayment(p)}
                                aria-label={`Excluir ${p.description}`}
                                className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              ) : expenses.length === 0 ? (
                <EmptyState
                  compact
                  icon={Receipt}
                  title="Nenhuma despesa registrada"
                  description="Anote gastos com equipamentos, aplicativos, iluminação, transporte ou cenários para calcular seu lucro real."
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingExpense(null)
                        setExpenseFormOpen(true)
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      Registrar primeira despesa
                    </Button>
                  }
                />
              ) : filteredExpenses.length === 0 ? (
                <EmptyState
                  compact
                  icon={Search}
                  title="Nenhuma despesa encontrada"
                  description="Tente outro termo na busca."
                />
              ) : (
                <div className="divide-y divide-creora-border">
                  {filteredExpenses.map((e) => (
                    <div
                      key={e.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-creora-text">
                            {e.description}
                          </p>
                          <Badge variant="default">
                            {EXPENSE_CATEGORY_LABELS[e.category]}
                          </Badge>
                        </div>
                        <p className="text-xs text-creora-muted">
                          Data: {formatDate(e.expense_date)}
                          {e.payment_method ? ` • ${e.payment_method}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        <p className="font-heading text-base font-semibold text-status-danger-text">
                          −{formatCurrency(e.amount)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(e)
                            setExpenseFormOpen(true)
                          }}
                          aria-label={`Editar ${e.description}`}
                          className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingExpense(e)}
                          aria-label={`Excluir ${e.description}`}
                          className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modais */}
      <PaymentFormModal
        open={paymentFormOpen}
        onClose={() => {
          setPaymentFormOpen(false)
          setEditingPayment(null)
        }}
        paymentToEdit={editingPayment}
        onSaved={() => void loadAll()}
      />

      <PartialPaymentModal
        payment={partialPaymentTarget}
        onClose={() => setPartialPaymentTarget(null)}
        onUpdated={(updated) =>
          setPayments((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          )
        }
      />

      <ExpenseFormModal
        open={expenseFormOpen}
        onClose={() => {
          setExpenseFormOpen(false)
          setEditingExpense(null)
        }}
        expenseToEdit={editingExpense}
        onSaved={(saved) => {
          setExpenses((prev) => {
            const exists = prev.some((e) => e.id === saved.id)
            return exists
              ? prev.map((e) => (e.id === saved.id ? saved : e))
              : [saved, ...prev]
          })
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingPayment)}
        onClose={() => setDeletingPayment(null)}
        onConfirm={() => void handleConfirmDeletePayment()}
        isLoading={isDeletingPayment}
        title="Excluir receita"
        description={
          deletingPayment
            ? `Tem certeza que deseja excluir "${deletingPayment.description}" e seu histórico de recebimentos?`
            : ''
        }
      />

      <ConfirmDialog
        open={Boolean(deletingExpense)}
        onClose={() => setDeletingExpense(null)}
        onConfirm={() => void handleConfirmDeleteExpense()}
        isLoading={isDeletingExpense}
        title="Excluir despesa"
        description={
          deletingExpense
            ? `Confirma a exclusão da despesa "${deletingExpense.description}"?`
            : ''
        }
      />
    </div>
  )
}
