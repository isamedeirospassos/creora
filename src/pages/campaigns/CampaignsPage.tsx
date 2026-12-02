import {
  AlertCircle,
  FolderKanban,
  LayoutList,
  Columns3,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import * as React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CampaignFormModal } from '@/components/campaigns/CampaignFormModal'
import { KanbanBoard } from '@/components/campaigns/KanbanBoard'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { diffDaysFromToday, formatCurrency, formatDate, getInitials } from '@/lib/formatters'
import { parsePlanBackendError } from '@/lib/planRules'
import { cn } from '@/lib/utils'
import {
  type CampaignWithStats,
  deleteCampaign,
  listCampaigns,
  updateCampaignStatus,
} from '@/services/campaignService'
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUS_TONE,
  type Campaign,
  type CampaignStatus,
  PARTNERSHIP_LABELS,
  type PartnershipType,
} from '@/types/database'

const STATUS_KEYS = Object.keys(CAMPAIGN_STATUS_LABELS) as CampaignStatus[]
const KANBAN_COLUMNS = STATUS_KEYS.map((k) => ({ id: k, label: CAMPAIGN_STATUS_LABELS[k] }))
const CLOSED: CampaignStatus[] = ['delivered', 'cancelled']

type ViewMode = 'list' | 'kanban'

function isOverdue(c: Campaign) {
  const diff = diffDaysFromToday(c.due_date)
  return diff !== null && diff < 0 && !CLOSED.includes(c.status)
}

function MoneyLines({ c }: { c: Campaign }) {
  const agreed = Number(c.agreed_amount)
  const barter = Number(c.barter_value)
  if (agreed <= 0 && barter <= 0) return <span className="text-xs text-creora-muted">Sem valores</span>
  return (
    <div className="space-y-0.5 text-xs">
      {agreed > 0 && <p className="font-semibold text-creora-text">{formatCurrency(agreed)}</p>}
      {barter > 0 && <p className="text-creora-muted">Permuta: {formatCurrency(barter)}</p>}
    </div>
  )
}

export function CampaignsPage() {
  const { user } = useAuth()
  const {
    canUse,
    checkLimit,
    effectivePlanName,
    effectiveSlug,
    openUpgradeModal,
    refreshSubscription,
  } = useSubscription()
  const [searchParams, setSearchParams] = useSearchParams()

  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [view, setView] = React.useState<ViewMode>('list')
  const [search, setSearch] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [typeFilter, setTypeFilter] = React.useState('all')
  const [brandFilter, setBrandFilter] = React.useState('all')

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Campaign | null>(null)
  const [defaultBrandId, setDefaultBrandId] = React.useState<string | undefined>()
  const [deleting, setDeleting] = React.useState<Campaign | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const load = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      setCampaigns(await listCampaigns())
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao carregar campanhas.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  // Abre o formulário via ?nova=1&marca=ID (vindo da página da marca)
  React.useEffect(() => {
    if (!isLoading && searchParams.get('nova') === '1') {
      const currentActiveCount = campaigns.filter((c) => !CLOSED.includes(c.status)).length
      const currentLimit = checkLimit('active_campaigns', currentActiveCount)
      if (!currentLimit.allowed) {
        openUpgradeModal({
          title: `Limite de ${currentLimit.limit} campanhas ativas atingido`,
          description:
            effectiveSlug === 'free'
              ? `No plano Free você pode manter até ${currentLimit.limit} campanhas ativas ao mesmo tempo. Faça upgrade para Creator ou Creator Pro.`
              : `No plano Creator você pode manter até ${currentLimit.limit} campanhas ativas ao mesmo tempo. Faça upgrade para Creator Pro para campanhas ilimitadas.`,
          recommendedSlug: effectiveSlug === 'free' ? 'creator' : 'creator_pro',
        })
      } else {
        setEditing(null)
        setDefaultBrandId(searchParams.get('marca') ?? undefined)
        setFormOpen(true)
      }
      searchParams.delete('nova')
      searchParams.delete('marca')
      setSearchParams(searchParams, { replace: true })
    }
  }, [isLoading, campaigns, checkLimit, effectiveSlug, openUpgradeModal, searchParams, setSearchParams])

  const brandOptions = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const c of campaigns) if (c.brands) map.set(c.brands.id, c.brands.name)
    return Array.from(map, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label)
    )
  }, [campaigns])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return campaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      if (typeFilter !== 'all' && c.partnership_type !== typeFilter) return false
      if (brandFilter !== 'all' && c.brand_id !== brandFilter) return false
      if (q && !`${c.name} ${c.brands?.name ?? ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [campaigns, search, statusFilter, typeFilter, brandFilter])

  const hasFilters = search || statusFilter !== 'all' || typeFilter !== 'all' || brandFilter !== 'all'

  const activeCampaignCount = React.useMemo(
    () => campaigns.filter((c) => !CLOSED.includes(c.status)).length,
    [campaigns]
  )
  const campaignLimit = checkLimit('active_campaigns', activeCampaignCount)
  const hasKanban = canUse('kanban')
  const effectiveView: ViewMode = view === 'kanban' && !hasKanban ? 'list' : view

  const changeStatus = async (campaign: CampaignWithStats, status: CampaignStatus) => {
    if (!user || campaign.status === status) return
    const previous = campaign.status
    setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? { ...c, status } : c)))
    try {
      await updateCampaignStatus(user.id, campaign.id, status)
      void refreshSubscription()
      toast.success(`Status: ${CAMPAIGN_STATUS_LABELS[status]}`)
    } catch (err) {
      setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? { ...c, status: previous } : c)))
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar status.'
      const planErr = parsePlanBackendError(msg)
      if (planErr) {
        openUpgradeModal({
          title: 'Limite de campanhas ativas atingido',
          description: planErr.message,
          recommendedSlug: planErr.requiredPlan ?? (effectiveSlug === 'free' ? 'creator' : 'creator_pro'),
        })
        return
      }
      toast.error(msg)
    }
  }

  const confirmDelete = async () => {
    if (!user || !deleting) return
    setIsDeleting(true)
    try {
      await deleteCampaign(user.id, deleting.id)
      setCampaigns((prev) => prev.filter((c) => c.id !== deleting.id))
      void refreshSubscription()
      toast.success(`Campanha "${deleting.name}" excluída.`)
      setDeleting(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir campanha.')
    } finally {
      setIsDeleting(false)
    }
  }

  const openNew = () => {
    if (!campaignLimit.allowed) {
      const nextPlan = effectiveSlug === 'free' ? 'creator' : 'creator_pro'
      openUpgradeModal({
        title: `Limite de ${campaignLimit.limit} campanhas ativas atingido`,
        description:
          effectiveSlug === 'free'
            ? `No plano Free você pode manter até ${campaignLimit.limit} campanhas ativas ao mesmo tempo. Conclua uma campanha atual ou faça upgrade para Creator (até 15) ou Creator Pro (ilimitadas).`
            : `No plano Creator você pode manter até ${campaignLimit.limit} campanhas ativas ao mesmo tempo. Faça upgrade para o Creator Pro para criar campanhas ilimitadas.`,
        recommendedSlug: nextPlan,
      })
      return
    }
    setEditing(null)
    setDefaultBrandId(undefined)
    setFormOpen(true)
  }

  const statusSelect = (c: CampaignWithStats) => (
    <select
      value={c.status}
      onChange={(e) => void changeStatus(c, e.target.value as CampaignStatus)}
      aria-label={`Alterar status de ${c.name}`}
      className="h-8 w-full rounded-lg border border-creora-border bg-white px-2 text-xs text-creora-text focus:border-creora-purple focus:outline-none"
    >
      {STATUS_KEYS.map((s) => (
        <option key={s} value={s}>
          {CAMPAIGN_STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">Campanhas</h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Acompanhe cada parceria, do planejamento à entrega.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-creora-border bg-white p-0.5">
            {([
              ['list', LayoutList, 'Lista'],
              ['kanban', Columns3, 'Kanban'],
            ] as const).map(([mode, Icon, label]) => {
              const locked = mode === 'kanban' && !hasKanban
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (locked) {
                      openUpgradeModal({
                        title: 'Kanban completo é exclusivo do Creator Pro',
                        description:
                          'Visualize suas campanhas em colunas arrastáveis por etapa no plano Creator Pro.',
                        recommendedSlug: 'creator_pro',
                      })
                      return
                    }
                    setView(mode)
                  }}
                  aria-pressed={effectiveView === mode}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    effectiveView === mode
                      ? 'bg-creora-purple text-white'
                      : 'text-creora-muted hover:text-creora-text'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                  {locked && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                      <Sparkles className="h-2.5 w-2.5" />
                      Pro
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            Nova campanha
          </Button>
        </div>
      </div>

      {!isLoading &&
        campaignLimit.limit !== null &&
        (campaignLimit.nearLimit || !campaignLimit.allowed) && (
          <PlanNoticeBanner
            tone={!campaignLimit.allowed ? 'warning' : 'info'}
            badge={effectivePlanName}
            title={
              !campaignLimit.allowed
                ? `Limite de ${campaignLimit.limit} campanhas ativas atingido`
                : `Você está com ${campaignLimit.current} de ${campaignLimit.limit} campanhas ativas`
            }
            description={
              effectiveSlug === 'free'
                ? 'Campanhas já cadastradas continuam salvas. Para gerenciar até 15 campanhas ativas ou campanhas ilimitadas, escolha o plano Creator ou Creator Pro.'
                : 'Suas campanhas existentes permanecem disponíveis. Faça upgrade para Creator Pro para criar campanhas ilimitadas e liberar o Kanban completo.'
            }
            actionLabel="Fazer upgrade"
            actionTo={`/meu-plano?upgrade=${effectiveSlug === 'free' ? 'creator' : 'creator_pro'}`}
          />
        )}

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar campanha ou marca..."
              aria-label="Buscar campanhas"
              className="h-10 w-full rounded-xl border border-creora-border bg-creora-bg/60 pl-10 pr-3 text-sm placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none focus:ring-2 focus:ring-creora-purple/20"
            />
          </div>
          <Select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os status' },
              ...STATUS_KEYS.map((k) => ({ value: k, label: CAMPAIGN_STATUS_LABELS[k] })),
            ]}
          />
          <Select
            aria-label="Filtrar por tipo de parceria"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os tipos' },
              ...(Object.keys(PARTNERSHIP_LABELS) as PartnershipType[]).map((k) => ({
                value: k,
                label: PARTNERSHIP_LABELS[k],
              })),
            ]}
          />
          <Select
            aria-label="Filtrar por marca"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            options={[{ value: 'all', label: 'Todas as marcas' }, ...brandOptions]}
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando campanhas...</p>
        </div>
      ) : errorMessage ? (
        <Card>
          <CardContent className="space-y-3 p-6 text-center">
            <AlertCircle className="mx-auto h-6 w-6 text-status-danger-text" />
            <p className="text-sm font-medium text-creora-text">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="Nenhuma campanha cadastrada"
          description="Crie sua primeira campanha vinculada a uma marca para acompanhar entregáveis, prazos e valores."
          action={
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Criar primeira campanha
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhuma campanha encontrada"
          description="Ajuste a busca ou os filtros."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
                setTypeFilter('all')
                setBrandFilter('all')
              }}
            >
              Limpar filtros
            </Button>
          }
        />
      ) : effectiveView === 'kanban' ? (
        <KanbanBoard
          columns={KANBAN_COLUMNS}
          items={filtered}
          getColumnId={(c) => c.status}
          onMove={(c, col) => void changeStatus(c, col as CampaignStatus)}
          renderCard={(c) => (
            <Card className="space-y-2.5 p-3.5 shadow-none">
              <div className="flex items-start justify-between gap-2">
                <Link
                  to={`/campanhas/${c.id}`}
                  className="min-w-0 text-sm font-semibold text-creora-text hover:text-creora-purple"
                >
                  <span className="line-clamp-2">{c.name}</span>
                </Link>
                {isOverdue(c) && <Badge variant="danger">Atrasada</Badge>}
              </div>
              <p className="truncate text-xs text-creora-muted">{c.brands?.name ?? 'Marca'}</p>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="purple">{PARTNERSHIP_LABELS[c.partnership_type]}</Badge>
                <MoneyLines c={c} />
              </div>
              <div className="flex items-center justify-between text-[11px] text-creora-muted">
                <span>{c.due_date ? `Prazo ${formatDate(c.due_date)}` : 'Sem prazo'}</span>
                <span>
                  {c.deliverablesDone}/{c.deliverablesTotal} entregáveis
                </span>
              </div>
              {statusSelect(c)}
            </Card>
          )}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const progress = c.deliverablesTotal
              ? Math.round((c.deliverablesDone / c.deliverablesTotal) * 100)
              : 0
            return (
              <Card key={c.id} className="transition-colors hover:border-creora-lilac">
                <CardContent className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-creora-border bg-creora-lilac-light/60 font-heading text-sm font-semibold text-creora-purple">
                      {c.brands?.logo_url ? (
                        <img src={c.brands.logo_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        getInitials(c.brands?.name ?? 'Marca')
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/campanhas/${c.id}`}
                        className="block truncate font-heading text-base font-semibold text-creora-text hover:text-creora-purple"
                      >
                        {c.name}
                      </Link>
                      <p className="truncate text-xs text-creora-muted">
                        {c.brands?.name ?? 'Marca'} • {PARTNERSHIP_LABELS[c.partnership_type]}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 lg:justify-end">
                    <div className="w-28">
                      <MoneyLines c={c} />
                    </div>
                    <div className="w-28 text-xs">
                      <p className="text-creora-muted">Prazo</p>
                      <p className={cn('font-medium', isOverdue(c) ? 'text-status-danger-text' : 'text-creora-text')}>
                        {c.due_date ? formatDate(c.due_date) : '—'}
                        {isOverdue(c) && ' (atrasada)'}
                      </p>
                    </div>
                    <div className="w-32 text-xs">
                      <p className="text-creora-muted">
                        Entregáveis {c.deliverablesDone}/{c.deliverablesTotal}
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-creora-lilac-light">
                        <div
                          className="h-full rounded-full bg-creora-purple transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                    <div className="w-44">{statusSelect(c)}</div>
                    <div className="flex items-center gap-1">
                      <Badge variant={CAMPAIGN_STATUS_TONE[c.status]} className="hidden xl:inline-flex">
                        {CAMPAIGN_STATUS_LABELS[c.status]}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(c)
                          setFormOpen(true)
                        }}
                        aria-label={`Editar ${c.name}`}
                        className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(c)}
                        aria-label={`Excluir ${c.name}`}
                        className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {hasFilters && !isLoading && filtered.length > 0 && (
        <p className="text-center text-xs text-creora-muted">
          Mostrando {filtered.length} de {campaigns.length} campanhas.
        </p>
      )}

      <CampaignFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        campaignToEdit={editing}
        defaultBrandId={defaultBrandId}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        isLoading={isDeleting}
        title="Excluir campanha"
        description={
          deleting
            ? `Excluir "${deleting.name}"? Todos os entregáveis dela também serão removidos. Esta ação não pode ser desfeita.`
            : ''
        }
      />
    </div>
  )
}
