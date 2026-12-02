import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Columns3,
  ExternalLink,
  FileText,
  LayoutList,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Video,
  Wallet,
} from 'lucide-react'
import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CampaignSyncAgendaModal } from '@/components/agenda/CampaignSyncAgendaModal'
import { CampaignFormModal } from '@/components/campaigns/CampaignFormModal'
import { DeliverableFormModal } from '@/components/campaigns/DeliverableFormModal'
import { KanbanBoard } from '@/components/campaigns/KanbanBoard'
import { PartialPaymentModal } from '@/components/finance/PartialPaymentModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { diffDaysFromToday, formatCurrency, formatDate, getInitials } from '@/lib/formatters'
import { cn, toSafeExternalUrl } from '@/lib/utils'
import {
  confirmCampaignQuickReceipt,
  deleteCampaign,
  deleteDeliverable,
  getCampaignBundle,
  updateCampaignStatus,
  updateDeliverableStatus,
} from '@/services/campaignService'
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUS_TONE,
  type Campaign,
  type CampaignStatus,
  DELIVERABLE_STATUS_LABELS,
  DELIVERABLE_STATUS_TONE,
  type Deliverable,
  type DeliverableStatus,
  PARTNERSHIP_LABELS,
  type Payment,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONE,
} from '@/types/database'

const CAMPAIGN_STATUS_KEYS = Object.keys(CAMPAIGN_STATUS_LABELS) as CampaignStatus[]
const DELIVERABLE_KEYS = Object.keys(DELIVERABLE_STATUS_LABELS) as DeliverableStatus[]
const DELIVERABLE_COLUMNS = DELIVERABLE_KEYS.map((k) => ({
  id: k,
  label: DELIVERABLE_STATUS_LABELS[k],
}))
const DONE: DeliverableStatus[] = ['approved', 'published']

function DateChip({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-creora-bg px-2 py-1 text-[11px] text-creora-muted">
      {label}: <strong className="font-medium text-creora-text">{formatDate(value)}</strong>
    </span>
  )
}

export function CampaignDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const {
    canUse,
    checkLimit,
    effectivePlanName,
    effectiveSlug,
    openUpgradeModal,
    refreshSubscription,
  } = useSubscription()

  const [campaign, setCampaign] = React.useState<Campaign | null>(null)
  const [deliverables, setDeliverables] = React.useState<Deliverable[]>([])
  const [payments, setPayments] = React.useState<Payment[]>([])
  const [isConfirmingReceipt, setIsConfirmingReceipt] = React.useState(false)
  const [partialModalTarget, setPartialModalTarget] = React.useState<Payment | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [view, setView] = React.useState<'list' | 'kanban'>('list')

  const [editCampaignOpen, setEditCampaignOpen] = React.useState(false)
  const [syncAgendaOpen, setSyncAgendaOpen] = React.useState(false)
  const [deleteCampaignOpen, setDeleteCampaignOpen] = React.useState(false)
  const [isDeletingCampaign, setIsDeletingCampaign] = React.useState(false)

  const [deliverableFormOpen, setDeliverableFormOpen] = React.useState(false)
  const [editingDeliverable, setEditingDeliverable] = React.useState<Deliverable | null>(null)
  const [deletingDeliverable, setDeletingDeliverable] = React.useState<Deliverable | null>(null)
  const [isDeletingDeliverable, setIsDeletingDeliverable] = React.useState(false)

  const load = React.useCallback(async () => {
    if (!id) return
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const bundle = await getCampaignBundle(id)
      setCampaign(bundle.campaign)
      setDeliverables(bundle.deliverables)
      setPayments(bundle.payments)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao carregar campanha.')
    } finally {
      setIsLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    void load()
  }, [load])

  const changeCampaignStatus = async (status: CampaignStatus) => {
    if (!user || !campaign || campaign.status === status) return
    const previous = campaign.status
    setCampaign({ ...campaign, status })
    try {
      await updateCampaignStatus(user.id, campaign.id, status)
      const refreshed = await getCampaignBundle(campaign.id)
      setPayments(refreshed.payments)
      toast.success(`Status: ${CAMPAIGN_STATUS_LABELS[status]}`)
    } catch (err) {
      setCampaign((c) => (c ? { ...c, status: previous } : c))
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status.')
    }
  }

  const handleQuickConfirmReceipt = async () => {
    if (!user || !campaign) return
    setIsConfirmingReceipt(true)
    try {
      await confirmCampaignQuickReceipt(user.id, campaign)
      const refreshed = await getCampaignBundle(campaign.id)
      setPayments(refreshed.payments)
      toast.success('Recebimento confirmado e atualizado no faturamento!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao confirmar recebimento.'
      )
    } finally {
      setIsConfirmingReceipt(false)
    }
  }

  const changeDeliverableStatus = async (d: Deliverable, status: DeliverableStatus) => {
    if (!user || d.status === status) return
    const previous = d.status
    setDeliverables((prev) => prev.map((x) => (x.id === d.id ? { ...x, status } : x)))
    try {
      await updateDeliverableStatus(user.id, d.id, status)
    } catch (err) {
      setDeliverables((prev) => prev.map((x) => (x.id === d.id ? { ...x, status: previous } : x)))
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status.')
    }
  }

  const handleDeleteCampaign = async () => {
    if (!user || !campaign) return
    setIsDeletingCampaign(true)
    try {
      await deleteCampaign(user.id, campaign.id)
      void refreshSubscription()
      toast.success(`Campanha "${campaign.name}" excluída.`)
      navigate('/campanhas', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir campanha.')
      setIsDeletingCampaign(false)
    }
  }

  const handleDeleteDeliverable = async () => {
    if (!user || !deletingDeliverable) return
    setIsDeletingDeliverable(true)
    try {
      await deleteDeliverable(user.id, deletingDeliverable.id)
      setDeliverables((prev) => prev.filter((d) => d.id !== deletingDeliverable.id))
      toast.success('Entregável excluído.')
      setDeletingDeliverable(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir entregável.')
    } finally {
      setIsDeletingDeliverable(false)
    }
  }

  const handleDeliverableSaved = (saved: Deliverable) => {
    setDeliverables((prev) =>
      prev.some((d) => d.id === saved.id)
        ? prev.map((d) => (d.id === saved.id ? saved : d))
        : [...prev, saved]
    )
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Spinner className="h-6 w-6" />
        <p className="text-sm text-creora-muted">Carregando campanha...</p>
      </div>
    )
  }

  if (errorMessage || !campaign) {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-8 text-center">
        <p className="text-sm font-medium text-creora-text">{errorMessage || 'Campanha não encontrada.'}</p>
        <Link to="/campanhas">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Voltar para campanhas
          </Button>
        </Link>
      </div>
    )
  }

  const agreed = Number(campaign.agreed_amount)
  const barter = Number(campaign.barter_value)
  const total = deliverables.length
  const done = deliverables.filter((d) => DONE.includes(d.status)).length
  const progress = total ? Math.round((done / total) * 100) : 0
  const dueDiff = diffDaysFromToday(campaign.due_date)
  const overdue = dueDiff !== null && dueDiff < 0 && !['delivered', 'cancelled'].includes(campaign.status)

  const deliverableStatusSelect = (d: Deliverable) => (
    <select
      value={d.status}
      onChange={(e) => void changeDeliverableStatus(d, e.target.value as DeliverableStatus)}
      aria-label={`Alterar status de ${d.title}`}
      className="h-8 w-full rounded-lg border border-creora-border bg-white px-2 text-xs text-creora-text focus:border-creora-purple focus:outline-none"
    >
      {DELIVERABLE_KEYS.map((s) => (
        <option key={s} value={s}>
          {DELIVERABLE_STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  )

  const deliverableActions = (d: Deliverable) => (
    <div className="flex items-center gap-1">
      {toSafeExternalUrl(d.content_url) && (
        <a
          href={toSafeExternalUrl(d.content_url)!}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir conteúdo"
          className="rounded-lg p-1.5 text-creora-purple hover:bg-creora-lilac-light"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      )}
      <button
        type="button"
        onClick={() => {
          setEditingDeliverable(d)
          setDeliverableFormOpen(true)
        }}
        aria-label={`Editar ${d.title}`}
        className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
      >
        <Pencil className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setDeletingDeliverable(d)}
        aria-label={`Excluir ${d.title}`}
        className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const hasAnyScheduleDate =
    Boolean(campaign.due_date) ||
    deliverables.some((d) =>
      Boolean(d.recording_date || d.editing_date || d.submission_date || d.publish_date)
    )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/campanhas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-muted hover:text-creora-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para campanhas
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {hasAnyScheduleDate && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSyncAgendaOpen(true)}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Enviar datas para Agenda
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setEditCampaignOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteCampaignOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            Excluir
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-5 p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-center gap-4">
              <Link
                to={`/marcas/${campaign.brand_id}`}
                className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-creora-border bg-creora-lilac-light font-heading text-base font-semibold text-creora-purple"
                aria-label={`Ver marca ${campaign.brands?.name ?? ''}`}
              >
                {campaign.brands?.logo_url ? (
                  <img src={campaign.brands.logo_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  getInitials(campaign.brands?.name ?? 'Marca')
                )}
              </Link>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-2xl font-semibold text-creora-text">{campaign.name}</h2>
                  <Badge variant={CAMPAIGN_STATUS_TONE[campaign.status]}>
                    {CAMPAIGN_STATUS_LABELS[campaign.status]}
                  </Badge>
                  {overdue && <Badge variant="danger">Atrasada</Badge>}
                </div>
                <p className="text-sm text-creora-muted">
                  <Link to={`/marcas/${campaign.brand_id}`} className="font-medium text-creora-purple hover:underline">
                    {campaign.brands?.name ?? 'Marca'}
                  </Link>{' '}
                  • {PARTNERSHIP_LABELS[campaign.partnership_type]}
                </p>
              </div>
            </div>

            <div className="w-full lg:w-56">
              <label htmlFor="campaign-status" className="mb-1.5 block text-xs font-medium text-creora-text">
                Status da campanha
              </label>
              <select
                id="campaign-status"
                value={campaign.status}
                onChange={(e) => void changeCampaignStatus(e.target.value as CampaignStatus)}
                className="h-10 w-full rounded-xl border border-creora-border bg-white px-3.5 text-sm focus:border-creora-purple focus:outline-none focus:ring-2 focus:ring-creora-purple/20"
              >
                {CAMPAIGN_STATUS_KEYS.map((s) => (
                  <option key={s} value={s}>
                    {CAMPAIGN_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 border-t border-creora-border pt-5 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl bg-creora-bg/70 p-3.5">
              <p className="text-[11px] text-creora-muted">Valor combinado</p>
              <p className="mt-0.5 font-heading text-lg font-semibold text-creora-text">
                {agreed > 0 ? formatCurrency(agreed) : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-creora-bg/70 p-3.5">
              <p className="text-[11px] text-creora-muted">Permuta estimada (separada do caixa)</p>
              <p className="mt-0.5 font-heading text-lg font-semibold text-creora-text">
                {barter > 0 ? formatCurrency(barter) : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-creora-bg/70 p-3.5">
              <p className="text-[11px] text-creora-muted">Período</p>
              <p className="mt-0.5 text-sm font-medium text-creora-text">
                {campaign.start_date ? formatDate(campaign.start_date) : '—'} →{' '}
                <span className={cn(overdue && 'text-status-danger-text')}>
                  {campaign.due_date ? formatDate(campaign.due_date) : '—'}
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-creora-bg/70 p-3.5">
              <p className="text-[11px] text-creora-muted">
                Entregáveis concluídos: {done}/{total}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-creora-lilac-light">
                <div className="h-full rounded-full bg-creora-purple transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </div>

          {(campaign.briefing || campaign.notes) && (
            <div className="grid gap-4 border-t border-creora-border pt-5 lg:grid-cols-2">
              {campaign.briefing && (
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-creora-muted">
                    <FileText className="h-3.5 w-3.5" /> Briefing
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-creora-text">{campaign.briefing}</p>
                </div>
              )}
              {campaign.notes && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-creora-muted">Observações</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-creora-text">{campaign.notes}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Financeiro da campanha */}
      {((agreed > 0 && campaign.partnership_type !== 'barter') || payments.length > 0) && (
        <Card>
          <CardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base">Financeiro da campanha</CardTitle>
                <CardDescription>
                  Acompanhe o pagamento do cachê e confirme quando o valor cair na conta
                </CardDescription>
              </div>
            </div>

            {campaign.status !== 'cancelled' &&
              agreed > 0 &&
              (payments.length === 0 || payments.some((p) => p.status !== 'received')) && (
                <Button
                  size="sm"
                  isLoading={isConfirmingReceipt}
                  onClick={() => void handleQuickConfirmReceipt()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Já recebi o valor
                </Button>
              )}
          </CardHeader>

          <CardContent>
            {payments.length === 0 ? (
              <div className="flex flex-col gap-2 rounded-xl border border-creora-border bg-creora-bg/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-creora-text">
                    {formatCurrency(agreed)} a receber
                  </p>
                  <p className="text-xs text-creora-muted">
                    Contabilizado em Valores a receber. Clique em "Já recebi o valor" quando o pagamento for concluído.
                  </p>
                </div>
                <Badge variant="warning">Aguardando recebimento</Badge>
              </div>
            ) : (
              <div className="divide-y divide-creora-border">
                {payments.map((p) => {
                  const rem = Math.max(0, Number(p.amount) - Number(p.amount_received ?? 0))
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-creora-text">
                            {p.description}
                          </p>
                          <Badge variant={PAYMENT_STATUS_TONE[p.status]}>
                            {PAYMENT_STATUS_LABELS[p.status]}
                          </Badge>
                        </div>
                        <p className="text-xs text-creora-muted">
                          Previsto: {formatDate(p.expected_date)}
                          {p.received_date ? ` • Recebido em ${formatDate(p.received_date)}` : ''}
                          {p.status === 'partially_received'
                            ? ` • Falta ${formatCurrency(rem)}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-heading text-base font-semibold text-creora-text">
                          {formatCurrency(p.amount)}
                        </span>
                        <Button
                          size="sm"
                          variant={p.status === 'received' ? 'outline' : 'secondary'}
                          onClick={() => setPartialModalTarget(p)}
                        >
                          {p.status === 'received' ? 'Histórico' : 'Registrar baixa'}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <CardTitle>Entregáveis</CardTitle>
            <CardDescription>Vídeos, stories e demais conteúdos combinados nesta campanha</CardDescription>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-creora-border bg-white p-0.5">
              {([
                ['list', LayoutList, 'Lista'],
                ['kanban', Columns3, 'Kanban'],
              ] as const).map(([mode, Icon, label]) => {
                const kanbanLocked = mode === 'kanban' && !canUse('kanban')
                const currentView = view === 'kanban' && !canUse('kanban') ? 'list' : view
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      if (kanbanLocked) {
                        openUpgradeModal({
                          title: 'Kanban completo é exclusivo do Creator Pro',
                          description:
                            'Organize entregáveis em colunas visuais por status no plano Creator Pro.',
                          recommendedSlug: 'creator_pro',
                        })
                        return
                      }
                      setView(mode)
                    }}
                    aria-pressed={currentView === mode}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      currentView === mode ? 'bg-creora-purple text-white' : 'text-creora-muted hover:text-creora-text'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                    {kanbanLocked && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                        <Sparkles className="h-2.5 w-2.5" />
                        Pro
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <Button
              size="sm"
              onClick={() => {
                const deliverableLimit = checkLimit(
                  'deliverables_per_campaign',
                  deliverables.length
                )
                if (!deliverableLimit.allowed) {
                  openUpgradeModal({
                    title: `Limite de ${deliverableLimit.limit} entregáveis por campanha`,
                    description: `O plano ${effectivePlanName} permite até ${deliverableLimit.limit} entregáveis nesta campanha. Faça upgrade para ampliar ou liberar entregáveis ilimitados no Creator Pro.`,
                    recommendedSlug: effectiveSlug === 'free' ? 'creator' : 'creator_pro',
                  })
                  return
                }
                setEditingDeliverable(null)
                setDeliverableFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Novo entregável
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {(() => {
            const dl = checkLimit('deliverables_per_campaign', deliverables.length)
            if (dl.limit === null || (!dl.nearLimit && dl.allowed)) return null
            return (
              <div className="mb-4">
                <PlanNoticeBanner
                  tone={!dl.allowed ? 'warning' : 'info'}
                  badge={effectivePlanName}
                  title={
                    !dl.allowed
                      ? `Esta campanha atingiu o limite de ${dl.limit} entregáveis`
                      : `Você usou ${dl.current} de ${dl.limit} entregáveis nesta campanha`
                  }
                  description="Todos os entregáveis já criados seguem disponíveis. Faça upgrade para adicionar mais entregáveis."
                  actionLabel="Ver planos"
                  actionTo={`/meu-plano?upgrade=${effectiveSlug === 'free' ? 'creator' : 'creator_pro'}`}
                />
              </div>
            )
          })()}
          {deliverables.length === 0 ? (
            <EmptyState
              compact
              icon={Video}
              title="Nenhum entregável cadastrado"
              description="Adicione os conteúdos combinados, como 2 vídeos para TikTok ou 5 stories, e acompanhe cada etapa."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingDeliverable(null)
                    setDeliverableFormOpen(true)
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Adicionar entregável
                </Button>
              }
            />
          ) : view === 'kanban' && canUse('kanban') ? (
            <KanbanBoard
              columns={DELIVERABLE_COLUMNS}
              items={deliverables}
              getColumnId={(d) => d.status}
              onMove={(d, col) => void changeDeliverableStatus(d, col as DeliverableStatus)}
              renderCard={(d) => (
                <Card className="space-y-2.5 p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-creora-text">{d.title}</p>
                    <Badge variant="default">{d.quantity}x</Badge>
                  </div>
                  <p className="text-xs text-creora-muted">{d.format}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <DateChip label="Envio" value={d.submission_date} />
                    <DateChip label="Publicação" value={d.publish_date} />
                  </div>
                  {deliverableStatusSelect(d)}
                  {deliverableActions(d)}
                </Card>
              )}
            />
          ) : (
            <div className="divide-y divide-creora-border">
              {deliverables.map((d) => {
                const late =
                  d.submission_date &&
                  !DONE.includes(d.status) &&
                  (diffDaysFromToday(d.submission_date) ?? 0) < 0
                return (
                  <div key={d.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-creora-text">{d.title}</p>
                        <Badge variant="default">
                          {d.quantity}x {d.format}
                        </Badge>
                        <Badge variant={DELIVERABLE_STATUS_TONE[d.status]}>
                          {DELIVERABLE_STATUS_LABELS[d.status]}
                        </Badge>
                        {late && <Badge variant="danger">Envio atrasado</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <DateChip label="Gravação" value={d.recording_date} />
                        <DateChip label="Edição" value={d.editing_date} />
                        <DateChip label="Envio" value={d.submission_date} />
                        <DateChip label="Publicação" value={d.publish_date} />
                      </div>
                      {d.brand_feedback && (
                        <p className="flex items-start gap-1.5 text-xs text-creora-muted">
                          <Send className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>Feedback: {d.brand_feedback}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 lg:justify-end">
                      <div className="w-44">{deliverableStatusSelect(d)}</div>
                      {deliverableActions(d)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <CampaignFormModal
        open={editCampaignOpen}
        onClose={() => setEditCampaignOpen(false)}
        campaignToEdit={campaign}
        onSaved={(saved) => {
          setCampaign(saved)
          void getCampaignBundle(saved.id).then((b) => setPayments(b.payments))
        }}
      />

      <PartialPaymentModal
        payment={partialModalTarget}
        onClose={() => setPartialModalTarget(null)}
        onUpdated={(updated) =>
          setPayments((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          )
        }
      />

      <CampaignSyncAgendaModal
        open={syncAgendaOpen}
        onClose={() => setSyncAgendaOpen(false)}
        campaign={campaign}
        deliverables={deliverables}
      />

      <DeliverableFormModal
        open={deliverableFormOpen}
        onClose={() => {
          setDeliverableFormOpen(false)
          setEditingDeliverable(null)
        }}
        campaignId={campaign.id}
        deliverableToEdit={editingDeliverable}
        onSaved={handleDeliverableSaved}
      />

      <ConfirmDialog
        open={deleteCampaignOpen}
        onClose={() => setDeleteCampaignOpen(false)}
        onConfirm={() => void handleDeleteCampaign()}
        isLoading={isDeletingCampaign}
        title="Excluir campanha"
        description={`Excluir "${campaign.name}"? Todos os entregáveis dela também serão removidos. Esta ação não pode ser desfeita.`}
      />

      <ConfirmDialog
        open={Boolean(deletingDeliverable)}
        onClose={() => setDeletingDeliverable(null)}
        onConfirm={() => void handleDeleteDeliverable()}
        isLoading={isDeletingDeliverable}
        title="Excluir entregável"
        description={deletingDeliverable ? `Excluir "${deletingDeliverable.title}"?` : ''}
      />
    </div>
  )
}
