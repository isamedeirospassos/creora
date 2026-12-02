import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Receipt,
  Sparkles,
  TrendingUp,
  Video,
  Wallet,
} from 'lucide-react'
import * as React from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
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
import { Input, Select } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatCurrency } from '@/lib/formatters'
import { listBrands } from '@/services/brandService'
import {
  computeReportSummary,
  fetchReportRawData,
  getDefaultReportFilters,
  type ReportFilters,
} from '@/services/reportsService'
import {
  type Brand,
  type Campaign,
  type Deliverable,
  type Expense,
  PARTNERSHIP_LABELS,
  type PartnershipType,
  type Payment,
} from '@/types/database'

const PARTNERSHIP_FILTER_OPTIONS = [
  { value: 'all', label: 'Todos os tipos de parceria' },
  ...(Object.keys(PARTNERSHIP_LABELS) as PartnershipType[]).map((k) => ({
    value: k,
    label: PARTNERSHIP_LABELS[k],
  })),
]

export function ReportsPage() {
  const { profile } = useAuth()
  const { canUse, effectivePlanName, openUpgradeModal } = useSubscription()
  const hasReportsBasic = canUse('reports_basic')
  const hasExportReports = canUse('export_reports')
  const [filters, setFilters] = React.useState<ReportFilters>(getDefaultReportFilters)
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [rawData, setRawData] = React.useState<{
    campaigns: Campaign[]
    deliverables: Deliverable[]
    payments: Payment[]
    expenses: Expense[]
  } | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [raw, brandList] = await Promise.all([
        fetchReportRawData(),
        listBrands(),
      ])
      setRawData(raw)
      setBrands(brandList)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao gerar relatórios.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const summary = React.useMemo(() => {
    if (!rawData) return null
    return computeReportSummary({ ...rawData, filters })
  }, [rawData, filters])

  const selectedBrandName = React.useMemo(() => {
    if (filters.brandId === 'all') return 'Todas as marcas'
    return brands.find((b) => b.id === filters.brandId)?.name ?? 'Marca'
  }, [brands, filters.brandId])

  const handleExportPDF = async () => {
    if (!hasExportReports) {
      openUpgradeModal({
        title: 'Exportação de relatórios em PDF é exclusiva do Creator Pro',
        description:
          'Exporte relatórios executivos em PDF e planilhas Excel para marcas, contabilidade e controle pessoal no plano Creator Pro.',
        recommendedSlug: 'creator_pro',
      })
      return
    }
    if (!summary) return
    try {
      const { exportReportToPDF } = await import('@/lib/exportReports')
      exportReportToPDF({
        summary,
        filters,
        brandNameLabel: selectedBrandName,
        creatorName: profile?.full_name || 'Criadora UGC',
      })
      toast.success('Relatório PDF exportado com sucesso!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível exportar o PDF.'
      )
    }
  }

  const handleExportExcel = async () => {
    if (!hasExportReports) {
      openUpgradeModal({
        title: 'Exportação de planilhas Excel é exclusiva do Creator Pro',
        description:
          'Baixe seus dados e indicadores consolidados em .xlsx com um clique no plano Creator Pro.',
        recommendedSlug: 'creator_pro',
      })
      return
    }
    if (!summary) return
    try {
      const { exportReportToExcel } = await import('@/lib/exportReports')
      exportReportToExcel({ summary, filters })
      toast.success('Planilha Excel (.xlsx) exportada com sucesso!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível exportar o Excel.'
      )
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Relatórios gerenciais
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Analise desempenho financeiro, pontualidade e produção com exportação em PDF e Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!summary || isLoading}
            onClick={() => void handleExportExcel()}
          >
            <FileSpreadsheet className="h-4 w-4 text-status-success-text" />
            Exportar Excel
            {!hasExportReports && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                <Sparkles className="h-2.5 w-2.5" />
                Pro
              </span>
            )}
          </Button>
          <Button
            size="sm"
            disabled={!summary || isLoading}
            onClick={() => void handleExportPDF()}
          >
            <Download className="h-4 w-4" />
            Exportar PDF
            {!hasExportReports && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Pro
              </span>
            )}
          </Button>
        </div>
      </div>

      {!hasReportsBasic && (
        <PlanNoticeBanner
          tone="info"
          badge={effectivePlanName}
          title="Você está visualizando o resumo básico do plano Free"
          description="Relatórios detalhados fazem parte do plano Creator, e relatórios avançados com exportação em PDF e Excel são exclusivos do Creator Pro."
          actionLabel="Ver planos"
          actionTo="/meu-plano?upgrade=creator_pro"
        />
      )}

      {/* Filtros */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-creora-muted">
            <Filter className="h-3.5 w-3.5 text-creora-purple" />
            Filtros do relatório
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Data inicial"
              type="date"
              value={filters.startDate}
              onChange={(e) =>
                setFilters((f) => ({ ...f, startDate: e.target.value }))
              }
            />
            <Input
              label="Data final"
              type="date"
              value={filters.endDate}
              onChange={(e) =>
                setFilters((f) => ({ ...f, endDate: e.target.value }))
              }
            />
            <Select
              label="Marca"
              value={filters.brandId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, brandId: e.target.value }))
              }
              options={[
                { value: 'all', label: 'Todas as marcas' },
                ...brands.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
            <Select
              label="Tipo de parceria"
              value={filters.partnershipType}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  partnershipType: e.target.value as 'all' | PartnershipType,
                }))
              }
              options={PARTNERSHIP_FILTER_OPTIONS}
            />
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Consolidando indicadores...</p>
        </div>
      ) : errorMessage || !summary ? (
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <AlertCircle className="mx-auto h-6 w-6 text-status-danger-text" />
            <p className="text-sm font-medium text-creora-text">
              {errorMessage || 'Falha ao gerar relatório.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Indicadores consolidados */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="p-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Faturamento recebido
                  </p>
                  <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                    {formatCurrency(summary.totalRevenueReceived)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Ticket médio: {formatCurrency(summary.averageTicketPerCampaign)}
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-success-bg text-status-success-text">
                  <Wallet className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-creora-muted">Despesas</p>
                  <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                    {formatCurrency(summary.totalExpenses)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Resultado: {formatCurrency(summary.operatingResult)}
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-danger-bg text-status-danger-text">
                  <Receipt className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Campanhas concluídas
                  </p>
                  <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                    {summary.completedCampaignsCount}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    Vídeos produzidos: {summary.videosProducedCount}
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                  <Video className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-creora-muted">
                    Entregas dentro do prazo
                  </p>
                  <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                    {summary.onTimeRatePercent !== null
                      ? `${summary.onTimeRatePercent}%`
                      : '—'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-creora-muted">
                    {summary.deliveriesEvaluatedCount > 0
                      ? `${summary.deliveriesOnTimeCount} de ${summary.deliveriesEvaluatedCount} avaliadas`
                      : 'Nenhuma entrega finalizada avaliada'}
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-info-bg text-status-info-text">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Gráficos */}
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Evolução do faturamento por mês</CardTitle>
                <CardDescription>
                  Receitas monetárias efetivamente recebidas no recorte
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.revenueByMonth.length === 0 ? (
                  <EmptyState
                    compact
                    icon={TrendingUp}
                    title="Sem receitas recebidas neste filtro"
                    description="Ajuste o período ou registre recebimentos no módulo financeiro."
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={summary.revenueByMonth}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="creoraRev" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8063A8" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#8063A8" stopOpacity={0} />
                          </linearGradient>
                        </defs>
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
                          tickFormatter={(v: number) => `R$ ${v}`}
                        />
                        <Tooltip
                          formatter={(val) => formatCurrency(Number(val))}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #EAE5EE',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          name="Faturamento"
                          stroke="#8063A8"
                          strokeWidth={2.5}
                          fill="url(#creoraRev)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Faturamento por marca</CardTitle>
                <CardDescription>
                  Ranking das marcas no período selecionado
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.revenueByBrand.length === 0 ? (
                  <EmptyState
                    compact
                    icon={BarChart3}
                    title="Sem dados por marca"
                    description="Nenhuma receita recebida para os filtros selecionados."
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.revenueByBrand}
                        layout="vertical"
                        margin={{ top: 6, right: 16, left: 10, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="#EAE5EE"
                        />
                        <XAxis
                          type="number"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#918B98', fontSize: 11 }}
                          tickFormatter={(v: number) => `R$ ${v}`}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={110}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#302B35', fontSize: 12 }}
                        />
                        <Tooltip
                          formatter={(val) => formatCurrency(Number(val))}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #EAE5EE',
                            fontSize: '12px',
                          }}
                        />
                        <Bar
                          dataKey="total"
                          name="Recebido"
                          fill="#8063A8"
                          radius={[0, 6, 6, 0]}
                          maxBarSize={26}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Receita por tipo de parceria + Permutas */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle>Receita por tipo de parceria</CardTitle>
                <CardDescription>
                  Valores monetários recebidos agrupados por modalidade (permutas exibidas à parte)
                </CardDescription>
              </div>
              {summary.totalBarterEstimated > 0 && (
                <Badge variant="purple">
                  Permutas estimadas: {formatCurrency(summary.totalBarterEstimated)}
                </Badge>
              )}
            </CardHeader>
            <CardContent>
              {summary.revenueByPartnership.length === 0 ? (
                <p className="py-4 text-center text-xs text-creora-muted">
                  Nenhuma receita monetária registrada para este filtro.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {summary.revenueByPartnership.map((item) => (
                    <div
                      key={item.name}
                      className="rounded-xl border border-creora-border bg-creora-bg/60 p-4"
                    >
                      <p className="text-xs font-medium text-creora-muted">
                        {item.name}
                      </p>
                      <p className="mt-1 font-heading text-lg font-semibold text-creora-text">
                        {formatCurrency(item.total)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
