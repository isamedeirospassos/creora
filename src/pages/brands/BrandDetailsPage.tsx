import {
  ArrowLeft,
  AtSign,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  FolderKanban,
  Globe,
  Mail,
  MessageSquareText,
  Package,
  Pencil,
  Phone,
  Save,
  Trash2,
  User,
} from 'lucide-react'
import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { BrandFormModal } from '@/components/brands/BrandFormModal'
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
import { Select, Textarea } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatCurrency, formatDate, getInitials } from '@/lib/formatters'
import { toSafeExternalUrl } from '@/lib/utils'
import {
  type BrandDetailsBundle,
  deleteBrand,
  getBrandDetailsBundle,
  updateBrand,
} from '@/services/brandService'
import {
  BRAND_STATUS_CONFIG,
  type BrandStatus,
  CAMPAIGN_STATUS_LABELS,
  PARTNERSHIP_LABELS,
  PRODUCT_STATUS_LABELS,
} from '@/types/database'

const STATUS_SELECT_OPTIONS: Array<{ value: BrandStatus; label: string }> = (
  Object.keys(BRAND_STATUS_CONFIG) as BrandStatus[]
).map((k) => ({
  value: k,
  label: BRAND_STATUS_CONFIG[k].label,
}))

export function BrandDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { checkLimit, effectivePlanName, effectiveSlug, openUpgradeModal, refreshSubscription } =
    useSubscription()

  const [bundle, setBundle] = React.useState<BrandDetailsBundle | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [editModalOpen, setEditModalOpen] = React.useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false)
  const [isDeleting, setIsDeleting] = React.useState(false)

  // Notas e histórico de relacionamento editáveis diretamente
  const [notesDraft, setNotesDraft] = React.useState('')
  const [relationshipDraft, setRelationshipDraft] = React.useState('')
  const [isSavingNotes, setIsSavingNotes] = React.useState(false)
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false)

  const loadDetails = React.useCallback(async () => {
    if (!id) return
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await getBrandDetailsBundle(id)
      setBundle(data)
      setNotesDraft(data.brand.notes ?? '')
      setRelationshipDraft(data.brand.relationship_notes ?? '')
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar detalhes da marca.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    void loadDetails()
  }, [loadDetails])

  const handleQuickStatusChange = async (nextStatus: BrandStatus) => {
    if (!user || !bundle) return
    setIsUpdatingStatus(true)
    try {
      const updated = await updateBrand(user.id, bundle.brand.id, {
        status: nextStatus,
      })
      setBundle((prev) => (prev ? { ...prev, brand: updated } : prev))
      toast.success(`Status alterado para "${BRAND_STATUS_CONFIG[nextStatus].label}".`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar status.')
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleSaveRelationship = async () => {
    if (!user || !bundle) return
    setIsSavingNotes(true)
    try {
      const updated = await updateBrand(user.id, bundle.brand.id, {
        notes: notesDraft,
        relationship_notes: relationshipDraft,
      })
      setBundle((prev) => (prev ? { ...prev, brand: updated } : prev))
      toast.success('Observações e histórico atualizados!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar observações.')
    } finally {
      setIsSavingNotes(false)
    }
  }

  const handleDelete = async () => {
    if (!user || !bundle) return
    setIsDeleting(true)
    try {
      await deleteBrand(user.id, bundle.brand.id)
      void refreshSubscription()
      toast.success(`Marca "${bundle.brand.name}" excluída.`)
      navigate('/marcas', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir marca.')
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Spinner className="h-6 w-6" />
        <p className="text-sm text-creora-muted">Carregando ficha da marca...</p>
      </div>
    )
  }

  if (errorMessage || !bundle) {
    return (
      <div className="mx-auto max-w-lg py-8 text-center space-y-4">
        <p className="text-sm font-medium text-creora-text">
          {errorMessage || 'Marca não encontrada.'}
        </p>
        <Link to="/marcas">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Voltar para marcas
          </Button>
        </Link>
      </div>
    )
  }

  const { brand, campaigns, products, metrics } = bundle
  const statusCfg = BRAND_STATUS_CONFIG[brand.status]

  const instagramHref = brand.instagram
    ? `https://instagram.com/${brand.instagram.replace(/^@/, '')}`
    : null

  return (
    <div className="space-y-6">
      {/* Navegação superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/marcas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-muted hover:text-creora-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para todas as marcas
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditModalOpen(true)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar dados
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir
          </Button>
        </div>
      </div>

      {/* Cabeçalho da Marca */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-creora-border bg-creora-lilac-light font-heading text-xl font-semibold text-creora-purple">
                {brand.logo_url ? (
                  <img
                    src={brand.logo_url}
                    alt={brand.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(brand.name)
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-heading text-2xl font-semibold text-creora-text">
                    {brand.name}
                  </h2>
                  <Badge variant={statusCfg.badgeVariant}>{statusCfg.label}</Badge>
                </div>

                <p className="text-sm text-creora-muted">
                  {brand.segment || 'Segmento não especificado'}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  {toSafeExternalUrl(brand.website) && (
                    <a
                      href={toSafeExternalUrl(brand.website)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-creora-purple hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Site oficial
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {brand.instagram && instagramHref && (
                    <a
                      href={instagramHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-creora-purple hover:underline"
                    >
                      <AtSign className="h-3.5 w-3.5" />
                      {brand.instagram.replace(/^@/, '')}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-creora-muted">
                    <Calendar className="h-3.5 w-3.5" />
                    Primeiro contato:{' '}
                    {brand.first_contact_date
                      ? formatDate(brand.first_contact_date)
                      : 'Não informado'}
                  </span>
                </div>
              </div>
            </div>

            {/* Atualização rápida de status */}
            <div className="w-full sm:w-56 shrink-0">
              <Select
                label="Atualizar status rápido"
                value={brand.status}
                disabled={isUpdatingStatus}
                options={STATUS_SELECT_OPTIONS}
                onChange={(e) =>
                  void handleQuickStatusChange(e.target.value as BrandStatus)
                }
              />
            </div>
          </div>

          {/* Informações de Contato */}
          <div className="mt-6 grid gap-4 border-t border-creora-border pt-5 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl bg-creora-bg/70 p-3.5">
              <User className="h-4 w-4 shrink-0 text-creora-purple" />
              <div className="min-w-0">
                <p className="text-[11px] text-creora-muted">Pessoa de contato</p>
                <p className="truncate text-sm font-medium text-creora-text">
                  {brand.contact_name || 'Não informado'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-creora-bg/70 p-3.5">
              <Mail className="h-4 w-4 shrink-0 text-creora-purple" />
              <div className="min-w-0">
                <p className="text-[11px] text-creora-muted">E-mail comercial</p>
                {brand.contact_email ? (
                  <a
                    href={`mailto:${brand.contact_email}`}
                    className="block truncate text-sm font-medium text-creora-purple hover:underline"
                  >
                    {brand.contact_email}
                  </a>
                ) : (
                  <p className="text-sm font-medium text-creora-text">
                    Não informado
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-creora-bg/70 p-3.5">
              <Phone className="h-4 w-4 shrink-0 text-creora-purple" />
              <div className="min-w-0">
                <p className="text-[11px] text-creora-muted">Telefone / WhatsApp</p>
                {brand.contact_phone ? (
                  <a
                    href={`tel:${brand.contact_phone}`}
                    className="block truncate text-sm font-medium text-creora-text hover:text-creora-purple"
                  >
                    {brand.contact_phone}
                  </a>
                ) : (
                  <p className="text-sm font-medium text-creora-text">
                    Não informado
                  </p>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Indicadores consolidados da Marca */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-creora-muted">
                Total faturado (recebido)
              </p>
              <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                {formatCurrency(metrics.totalBilledReceived)}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-success-bg text-status-success-text">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-creora-muted">
                Valores pendentes
              </p>
              <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                {formatCurrency(metrics.pendingAmount)}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-warning-bg text-status-warning-text">
              <Clock className="h-4 w-4" />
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
                {metrics.completedCampaignsCount}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-creora-muted">
                Produtos recebidos
              </p>
              <p className="mt-1 font-heading text-2xl font-semibold text-creora-text">
                {metrics.receivedProductsCount}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-info-bg text-status-info-text">
              <Package className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Histórico de Campanhas + Produtos Recebidos */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Histórico de campanhas</CardTitle>
              <CardDescription>
                Todas as campanhas vinculadas a {brand.name}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="default">{campaigns.length}</Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const campLimit = checkLimit('active_campaigns')
                  if (!campLimit.allowed) {
                    openUpgradeModal({
                      title: `Limite de ${campLimit.limit} campanhas ativas atingido`,
                      description: `O plano ${effectivePlanName} permite até ${campLimit.limit} campanhas ativas simultâneas. Faça upgrade para criar novas campanhas para esta marca.`,
                      recommendedSlug: effectiveSlug === 'free' ? 'creator' : 'creator_pro',
                    })
                    return
                  }
                  navigate(`/campanhas?nova=1&marca=${brand.id}`)
                }}
              >
                Nova campanha
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <EmptyState
                compact
                icon={FolderKanban}
                title="Nenhuma campanha registrada"
                description="As campanhas fechadas ou em negociação com esta marca aparecerão listadas aqui."
              />
            ) : (
              <div className="divide-y divide-creora-border">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/campanhas/${camp.id}`}
                        className="block truncate text-sm font-medium text-creora-text hover:text-creora-purple"
                      >
                        {camp.name}
                      </Link>
                      <p className="text-xs text-creora-muted">
                        {PARTNERSHIP_LABELS[camp.partnership_type]} •{' '}
                        {camp.due_date
                          ? `Prazo ${formatDate(camp.due_date)}`
                          : 'Sem prazo final'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <Badge variant="purple">
                        {CAMPAIGN_STATUS_LABELS[camp.status]}
                      </Badge>
                      {camp.agreed_amount > 0 && (
                        <p className="text-xs font-medium text-creora-text">
                          {formatCurrency(camp.agreed_amount)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Produtos recebidos</CardTitle>
              <CardDescription>
                Itens enviados por {brand.name} para produção UGC
              </CardDescription>
            </div>
            <Badge variant="default">{products.length}</Badge>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <EmptyState
                compact
                icon={Package}
                title="Nenhum produto registrado"
                description="Os produtos enviados por esta marca serão exibidos nesta seção com status de produção."
              />
            ) : (
              <div className="divide-y divide-creora-border">
                {products.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-creora-text">
                        {prod.name}
                      </p>
                      <p className="text-xs text-creora-muted">
                        {prod.received_date
                          ? `Recebido em ${formatDate(prod.received_date)}`
                          : 'Aguardando recebimento'}
                      </p>
                    </div>
                    <Badge variant="info">
                      {PRODUCT_STATUS_LABELS[prod.status]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Observações e Histórico de Relacionamento */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-creora-purple" />
            <CardTitle>Observações e histórico de relacionamento</CardTitle>
          </div>
          <CardDescription>
            Registre negociações, feedbacks, preferências criativas e histórico de conversas com a marca.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Textarea
              label="Observações gerais da marca"
              placeholder="Diretrizes fixas, tom de voz, condições habituais de pagamento..."
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="min-h-[130px]"
            />
            <Textarea
              label="Linha do tempo / Histórico de relacionamento"
              placeholder="Ex: 02/12/2026 — Enviei mídia kit atualizado por e-mail; retorno previsto para sexta-feira..."
              value={relationshipDraft}
              onChange={(e) => setRelationshipDraft(e.target.value)}
              className="min-h-[130px]"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => void handleSaveRelationship()}
              isLoading={isSavingNotes}
            >
              <Save className="h-4 w-4" />
              Salvar anotações
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Modal de Edição */}
      <BrandFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        brandToEdit={brand}
        onSaved={(updated) => {
          setBundle((prev) => (prev ? { ...prev, brand: updated } : prev))
          setNotesDraft(updated.notes ?? '')
        }}
      />

      {/* Confirmação de Exclusão */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
        isLoading={isDeleting}
        title="Excluir marca permanentemente"
        description={`Confirma a exclusão da marca "${brand.name}"? Esta ação não pode ser desfeita.`}
      />
    </div>
  )
}
