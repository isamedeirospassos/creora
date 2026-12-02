import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FolderKanban,
  ListTodo,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  Video,
  Wallet,
} from 'lucide-react'
import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import {
  CREORA_TIMEZONE,
  formatCurrency,
  formatDate,
  getSaoPauloTodayISO,
} from '@/lib/formatters'
import {
  type DashboardSummary,
  fetchDashboardSummary,
} from '@/services/dashboardService'
import { EVENT_TYPE_LABELS } from '@/types/database'

function buildNextSevenDays(todayISO: string) {
  const [y, m, d] = todayISO.split('-').map(Number)
  const days: Array<{ iso: string; weekday: string; dayNum: string }> = []

  for (let i = 0; i < 7; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i, 12, 0, 0))
    const iso = new Intl.DateTimeFormat('en-CA', {
      timeZone: CREORA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt)
    const weekday = new Intl.DateTimeFormat('pt-BR', {
      timeZone: CREORA_TIMEZONE,
      weekday: 'short',
    })
      .format(dt)
      .replace('.', '')
    const dayNum = iso.slice(8, 10)
    days.push({
      iso,
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      dayNum,
    })
  }
  return days
}

export function DashboardPage() {
  const { profile } = useAuth()
  const {
    checkLimit,
    effectivePlanName,
    effectiveSlug,
    subscription,
    trialDaysRemaining,
  } = useSubscription()
  const navigate = useNavigate()
  const [summary, setSummary] = React.useState<DashboardSummary | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const loadDashboard = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await fetchDashboardSummary()
      setSummary(data)
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os indicadores.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const todayISO = getSaoPauloTodayISO()
  const weekStrip = React.useMemo(() => buildNextSevenDays(todayISO), [todayISO])

  const firstName = profile?.full_name?.trim().split(' ')[0] || 'Criadora'

  if (isLoading) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3">
        <Spinner className="h-6 w-6" />
        <p className="text-sm text-creora-muted">
          Atualizando visão geral do seu negócio UGC...
        </p>
      </div>
    )
  }

  if (errorMessage || !summary) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-status-danger-bg text-status-danger-text">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-heading text-base font-semibold text-creora-text">
              Falha ao consultar o banco de dados
            </h3>
            <p className="text-xs text-creora-muted">{errorMessage}</p>
          </div>
          <Button variant="outline" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    )
  }

  const eventDatesSet = new Set(summary.upcomingEvents.map((e) => e.event_date))

  const kpiCards = [
    {
      label: 'Marcas ativas',
      value: String(summary.activeBrandsCount),
      helper:
        summary.totalBrandsCount > 0
          ? `${summary.totalBrandsCount} ${summary.totalBrandsCount === 1 ? 'cadastrada no total' : 'cadastradas no total'}`
          : 'Nenhuma marca cadastrada',
      icon: Building2,
      tone: 'purple' as const,
      href: '/marcas',
    },
    {
      label: 'Campanhas em andamento',
      value: String(summary.activeCampaignsCount),
      helper: 'Em produção, gravação ou ajustes',
      icon: FolderKanban,
      tone: 'info' as const,
      href: '/campanhas',
    },
    {
      label: 'Gravações agendadas',
      value: String(summary.scheduledRecordingsCount),
      helper: 'Próximas captações na agenda',
      icon: Video,
      tone: 'purple' as const,
      href: '/agenda',
    },
    {
      label: 'Entregas pendentes',
      value: String(summary.pendingDeliveriesCount),
      helper: 'Entregáveis em aberto',
      icon: Send,
      tone: 'warning' as const,
      href: '/campanhas',
    },
    {
      label: 'Aguardando aprovação',
      value: String(summary.awaitingApprovalsCount),
      helper: 'Enviados para retorno da marca',
      icon: Clock,
      tone: 'warning' as const,
      href: '/campanhas',
    },
    {
      label: 'Pagamentos pendentes',
      value: String(summary.pendingPaymentsCount),
      helper: 'Parcelas ou recebimentos abertos',
      icon: Wallet,
      tone: 'info' as const,
      href: '/financeiro',
    },
    {
      label: 'Faturamento do mês',
      value: formatCurrency(summary.monthlyRevenueReceived),
      helper: 'Receitas efetivamente recebidas',
      icon: DollarSign,
      tone: 'success' as const,
      href: '/financeiro',
    },
    {
      label: 'Valores a receber',
      value: formatCurrency(summary.totalReceivableAmount),
      helper: 'Saldo monetário previsto (sem permutas)',
      icon: TrendingUp,
      tone: 'purple' as const,
      href: '/financeiro',
    },
  ]

  const toneIconStyles = {
    purple: 'bg-creora-lilac-light text-creora-purple',
    success: 'bg-status-success-bg text-status-success-text',
    warning: 'bg-status-warning-bg text-status-warning-text',
    info: 'bg-status-info-bg text-status-info-text',
  }

  return (
    <div className="space-y-6">
      {/* Saudação + Ação Rápida */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl sm:text-2xl font-semibold text-creora-text">
            Olá, {firstName}
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Acompanhe os números reais das suas parcerias, entregas e finanças UGC.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDashboard()}
            title="Atualizar dados"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </Button>
          <Button size="sm" onClick={() => navigate('/marcas?nova=1')}>
            <Plus className="h-4 w-4" />
            Nova marca
          </Button>
        </div>
      </div>

      {(() => {
        const brandLimit = checkLimit('brands')
        const campaignLimit = checkLimit('active_campaigns')

        if (subscription?.status === 'trialing' && trialDaysRemaining > 0 && trialDaysRemaining <= 3) {
          return (
            <PlanNoticeBanner
              tone="purple"
              badge={`Teste gratuito · ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'dia restante' : 'dias restantes'}`}
              title="Seu período gratuito do Creator Pro está terminando"
              description="Ao final dos 7 dias, caso não haja uma assinatura ativa, sua conta volta automaticamente para o plano Free mantendo todos os seus dados salvos."
              actionLabel="Escolher plano"
              actionTo="/meu-plano"
            />
          )
        }

        if (
          (brandLimit.limit !== null && (brandLimit.nearLimit || !brandLimit.allowed)) ||
          (campaignLimit.limit !== null && (campaignLimit.nearLimit || !campaignLimit.allowed))
        ) {
          return (
            <PlanNoticeBanner
              tone={!brandLimit.allowed || !campaignLimit.allowed ? 'warning' : 'info'}
              badge={effectivePlanName}
              title="Você está próxima do limite do seu plano atual"
              description={`Marcas: ${brandLimit.current}${brandLimit.limit ? `/${brandLimit.limit}` : ''} · Campanhas ativas: ${campaignLimit.current}${campaignLimit.limit ? `/${campaignLimit.limit}` : ''}. Faça upgrade para ampliar sua capacidade sem perder dados.`}
              actionLabel="Ver planos"
              actionTo={`/meu-plano?upgrade=${effectiveSlug === 'free' ? 'creator' : 'creator_pro'}`}
            />
          )
        }
        return null
      })()}

      {/* Convite inicial caso ainda não exista nenhuma marca */}
      {summary.totalBrandsCount === 0 && (
        <div className="flex flex-col gap-4 rounded-2xl border border-creora-lilac/60 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="font-heading text-sm sm:text-base font-semibold text-creora-text">
                Comece cadastrando sua primeira marca parceira
              </h3>
              <p className="text-xs leading-relaxed text-creora-muted">
                Seu painel mostra exclusivamente dados reais do seu negócio. Cadastre
                uma marca em prospecção ou ativa para iniciar seu histórico profissional.
              </p>
            </div>
          </div>

          <Button
            onClick={() => navigate('/marcas?nova=1')}
            className="shrink-0"
          >
            Cadastrar marca
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Alertas Inteligentes */}
      {summary.smartAlerts.length > 0 && (
        <section aria-label="Alertas inteligentes" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-sm font-semibold text-creora-text">
              Alertas inteligentes
            </h3>
            <Badge variant="purple">
              {summary.smartAlerts.length}{' '}
              {summary.smartAlerts.length === 1 ? 'atenção' : 'atenções'}
            </Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {summary.smartAlerts.map((alert) => {
              const borderStyles =
                alert.severity === 'danger'
                  ? 'border-status-danger-border bg-status-danger-bg/50'
                  : alert.severity === 'warning'
                    ? 'border-status-warning-border bg-status-warning-bg/50'
                    : 'border-status-info-border bg-status-info-bg/50'

              const iconColor =
                alert.severity === 'danger'
                  ? 'text-status-danger-text'
                  : alert.severity === 'warning'
                    ? 'text-status-warning-text'
                    : 'text-status-info-text'

              return (
                <div
                  key={alert.id}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-4 ${borderStyles}`}
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-creora-text">
                        {alert.title}
                      </p>
                      <p className="text-xs text-creora-muted">{alert.description}</p>
                    </div>
                  </div>
                  <Link
                    to={alert.actionUrl}
                    className="shrink-0 text-xs font-semibold text-creora-purple hover:underline"
                  >
                    {alert.actionLabel}
                  </Link>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 8 Cards de Indicadores */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => (
          <Link key={card.label} to={card.href} className="group block">
            <Card className="h-full transition-all duration-150 group-hover:border-creora-lilac group-hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-creora-muted">
                      {card.label}
                    </p>
                    <p className="font-heading text-2xl font-semibold tracking-tight text-creora-text">
                      {card.value}
                    </p>
                  </div>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneIconStyles[card.tone]}`}
                  >
                    <card.icon className="h-[18px] w-[18px] stroke-[1.8]" />
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-creora-muted">{card.helper}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      {/* Gráfico Financeiro + Calendário Resumido */}
      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        {/* Gráfico Financeiro */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div className="space-y-0.5">
              <CardTitle>Visão financeira mensal</CardTitle>
              <CardDescription>
                Comparativo dos últimos 6 meses entre valores recebidos e valores pendentes
              </CardDescription>
            </div>
            <Link
              to="/financeiro"
              className="text-xs font-medium text-creora-purple hover:underline shrink-0"
            >
              Ver financeiro
            </Link>
          </CardHeader>
          <CardContent className="flex-1">
            {!summary.hasAnyFinancialData ? (
              <EmptyState
                compact
                icon={TrendingUp}
                title="Sem movimentações financeiras registradas"
                description="Assim que suas receitas e parcelas forem cadastradas, o gráfico exibirá automaticamente a evolução mensal de recebimentos."
              />
            ) : (
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.monthlyChart}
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
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                    />
                    <Bar
                      dataKey="recebido"
                      name="Recebido"
                      fill="#8063A8"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                    <Bar
                      dataKey="pendente"
                      name="Pendente"
                      fill="#B9A4D6"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Calendário Resumido */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div className="space-y-0.5">
              <CardTitle>Calendário resumido</CardTitle>
              <CardDescription>Próximos 7 dias e gravações agendadas</CardDescription>
            </div>
            <Link
              to="/agenda"
              className="text-xs font-medium text-creora-purple hover:underline shrink-0"
            >
              Abrir agenda
            </Link>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Faixa semanal */}
            <div className="grid grid-cols-7 gap-1.5">
              {weekStrip.map((day, idx) => {
                const hasEvent = eventDatesSet.has(day.iso)
                const isToday = idx === 0
                return (
                  <div
                    key={day.iso}
                    className={`flex flex-col items-center rounded-xl border py-2 text-center transition-colors ${
                      isToday
                        ? 'border-creora-purple bg-creora-lilac-light/60 text-creora-purple'
                        : 'border-creora-border bg-creora-bg/50 text-creora-text'
                    }`}
                  >
                    <span className="text-[10px] font-medium text-creora-muted">
                      {day.weekday}
                    </span>
                    <span className="mt-0.5 font-heading text-sm font-semibold">
                      {day.dayNum}
                    </span>
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        hasEvent ? 'bg-creora-purple' : 'bg-transparent'
                      }`}
                    />
                  </div>
                )
              })}
            </div>

            {summary.upcomingEvents.length === 0 ? (
              <EmptyState
                compact
                icon={Calendar}
                title="Nenhum compromisso agendado"
                description="Suas próximas gravações, reuniões com marcas e entregas aparecerão aqui."
              />
            ) : (
              <div className="divide-y divide-creora-border">
                {summary.upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-creora-text">
                        {ev.title}
                      </p>
                      <p className="truncate text-[11px] text-creora-muted">
                        {EVENT_TYPE_LABELS[ev.event_type]}
                        {ev.brands?.name ? ` • ${ev.brands.name}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-medium text-creora-purple">
                        {formatDate(ev.event_date, {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                      {ev.start_time && (
                        <p className="text-[11px] text-creora-muted">
                          {ev.start_time.slice(0, 5)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Próximas Atividades */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div className="space-y-0.5">
            <CardTitle>Próximas atividades</CardTitle>
            <CardDescription>
              Tarefas operacionais pendentes vinculadas à sua rotina criativa
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            {summary.smartAlerts.length === 0 && (
              <Badge variant="success" className="hidden sm:inline-flex">
                <CheckCircle2 className="h-3 w-3" />
                Sem atrasos críticos
              </Badge>
            )}
            <Link
              to="/agenda?tab=tarefas"
              className="text-xs font-medium text-creora-purple hover:underline shrink-0"
            >
              Ver tarefas
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {summary.upcomingTasks.length === 0 ? (
            <EmptyState
              compact
              icon={ListTodo}
              title="Nenhuma tarefa pendente no momento"
              description="Quando houver atividades e lembretes abertos, eles serão organizados aqui por ordem de vencimento."
              action={
                <Link to="/agenda?tab=tarefas">
                  <Button variant="outline" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Gerenciar tarefas
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-creora-border">
              {summary.upcomingTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-medium text-creora-text">
                      {task.title}
                    </p>
                    {task.brands?.name && (
                      <p className="text-xs text-creora-muted">
                        Marca: {task.brands.name}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {task.due_date && (
                      <Badge variant="default">{formatDate(task.due_date)}</Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
