import {
  AlertCircle,
  ExternalLink,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { AttachmentFormModal } from '@/components/contracts/AttachmentFormModal'
import { ContractFormModal } from '@/components/contracts/ContractFormModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { diffDaysFromToday, formatDate } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { listBrands } from '@/services/brandService'
import {
  deleteAttachment,
  deleteContract,
  listAttachments,
  listContracts,
  openAttachmentSignedUrl,
} from '@/services/contractsService'
import {
  type Attachment,
  ATTACHMENT_TYPE_LABELS,
  type AttachmentType,
  type Brand,
  type Contract,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_TONE,
} from '@/types/database'

function formatBytes(bytes: number | null): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function ContractsPage() {
  const { user } = useAuth()
  const { canUse, effectivePlanName, openUpgradeModal } = useSubscription()
  const hasContracts = canUse('contracts')
  const [activeTab, setActiveTab] = React.useState<'contratos' | 'documentos'>(
    'contratos'
  )

  const [contracts, setContracts] = React.useState<Contract[]>([])
  const [attachments, setAttachments] = React.useState<Attachment[]>([])
  const [brands, setBrands] = React.useState<Brand[]>([])

  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [searchTerm, setSearchTerm] = React.useState('')
  const [brandFilter, setBrandFilter] = React.useState('all')
  const [docTypeFilter, setDocTypeFilter] = React.useState('all')

  // Modais
  const [contractFormOpen, setContractFormOpen] = React.useState(false)
  const [editingContract, setEditingContract] = React.useState<Contract | null>(null)
  const [deletingContract, setDeletingContract] = React.useState<Contract | null>(
    null
  )
  const [isDeletingContract, setIsDeletingContract] = React.useState(false)

  const [attachFormOpen, setAttachFormOpen] = React.useState(false)
  const [attachContractId, setAttachContractId] = React.useState<string | undefined>()
  const [deletingAttachment, setDeletingAttachment] =
    React.useState<Attachment | null>(null)
  const [isDeletingAttachment, setIsDeletingAttachment] = React.useState(false)
  const [openingFileId, setOpeningFileId] = React.useState<string | null>(null)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [ctData, atData, brData] = await Promise.all([
        listContracts(),
        listAttachments(),
        listBrands(),
      ])
      setContracts(ctData)
      setAttachments(atData)
      setBrands(brData)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar contratos e documentos.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Alertas para contratos e direitos de uso de imagem próximos do vencimento (<= 15 dias)
  const contractAlerts = React.useMemo(() => {
    const alerts: Array<{ id: string; title: string; detail: string; urgent: boolean }> =
      []
    for (const c of contracts) {
      if (c.status === 'cancelled' || c.status === 'expired') continue

      const endDiff = diffDaysFromToday(c.end_date)
      if (endDiff !== null && endDiff <= 15) {
        alerts.push({
          id: `end-${c.id}`,
          title:
            endDiff < 0
              ? `Contrato vencido: ${c.title}`
              : endDiff === 0
                ? `Contrato vence hoje: ${c.title}`
                : `Contrato vence em ${endDiff} dias: ${c.title}`,
          detail: `${c.brands?.name ?? 'Marca'} • Término em ${formatDate(c.end_date)}`,
          urgent: endDiff <= 3,
        })
      }

      const imgDiff = diffDaysFromToday(c.image_rights_end_date)
      if (imgDiff !== null && imgDiff <= 15) {
        alerts.push({
          id: `img-${c.id}`,
          title:
            imgDiff < 0
              ? `Direito de imagem expirado: ${c.title}`
              : imgDiff === 0
                ? `Uso de imagem termina hoje: ${c.title}`
                : `Uso de imagem termina em ${imgDiff} dias: ${c.title}`,
          detail: `${c.brands?.name ?? 'Marca'} • Prazo até ${formatDate(c.image_rights_end_date)}`,
          urgent: imgDiff <= 3,
        })
      }
    }
    return alerts
  }, [contracts])

  const filteredContracts = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return contracts.filter((c) => {
      if (brandFilter !== 'all' && c.brand_id !== brandFilter) return false
      if (q) {
        const hay = `${c.title} ${c.brands?.name ?? ''} ${c.campaigns?.name ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [contracts, brandFilter, searchTerm])

  const filteredAttachments = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return attachments.filter((a) => {
      if (brandFilter !== 'all' && a.brand_id !== brandFilter) return false
      if (docTypeFilter !== 'all' && a.attachment_type !== docTypeFilter) return false
      if (q) {
        const hay = `${a.file_name} ${a.brands?.name ?? ''} ${a.campaigns?.name ?? ''} ${a.contracts?.title ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [attachments, brandFilter, docTypeFilter, searchTerm])

  const handleOpenFile = async (att: Attachment) => {
    setOpeningFileId(att.id)
    try {
      const signedUrl = await openAttachmentSignedUrl(att.file_path)
      window.open(signedUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao abrir arquivo protegido.'
      )
    } finally {
      setOpeningFileId(null)
    }
  }

  const handleConfirmDeleteContract = async () => {
    if (!user || !deletingContract) return
    setIsDeletingContract(true)
    try {
      await deleteContract(user.id, deletingContract.id)
      setContracts((prev) => prev.filter((c) => c.id !== deletingContract.id))
      toast.success('Contrato excluído.')
      setDeletingContract(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir contrato.')
    } finally {
      setIsDeletingContract(false)
    }
  }

  const handleConfirmDeleteAttachment = async () => {
    if (!user || !deletingAttachment) return
    setIsDeletingAttachment(true)
    try {
      await deleteAttachment(user.id, deletingAttachment)
      setAttachments((prev) => prev.filter((a) => a.id !== deletingAttachment.id))
      toast.success('Documento removido.')
      setDeletingAttachment(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir documento.')
    } finally {
      setIsDeletingAttachment(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Contratos e documentos
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Armazene contratos, briefings, comprovantes e prazos de uso de imagem com proteção privada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!hasContracts) {
                openUpgradeModal({
                  title: 'Contratos e direitos de imagem são recursos Creator Pro',
                  description:
                    'Você pode visualizar e baixar documentos já salvos normalmente. Faça upgrade para o Creator Pro para adicionar novos contratos e anexos.',
                  recommendedSlug: 'creator_pro',
                })
                return
              }
              setAttachContractId(undefined)
              setAttachFormOpen(true)
            }}
          >
            <Paperclip className="h-4 w-4" />
            Anexar documento
            {!hasContracts && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                <Sparkles className="h-2.5 w-2.5" />
                Pro
              </span>
            )}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (!hasContracts) {
                openUpgradeModal({
                  title: 'Gestão de contratos é exclusiva do Creator Pro',
                  description:
                    'Controle vencimentos contratuais e direitos de uso de imagem com o plano Creator Pro. Seus contratos já cadastrados continuam visíveis.',
                  recommendedSlug: 'creator_pro',
                })
                return
              }
              setEditingContract(null)
              setContractFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Novo contrato
            {!hasContracts && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Pro
              </span>
            )}
          </Button>
        </div>
      </div>

      {!hasContracts && (
        <PlanNoticeBanner
          tone="purple"
          badge={`${effectivePlanName} · Recurso Creator Pro`}
          title="Gestão de contratos e direitos de uso de imagem faz parte do Creator Pro"
          description="Todos os contratos e arquivos já cadastrados na sua conta permanecem disponíveis para consulta e download. Para criar novos contratos ou anexar novos documentos, faça upgrade para o Creator Pro."
          actionLabel="Conhecer Creator Pro"
          actionTo="/meu-plano?upgrade=creator_pro"
        />
      )}

      {/* Alertas de vencimento */}
      {contractAlerts.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {contractAlerts.map((al) => (
            <div
              key={al.id}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4',
                al.urgent
                  ? 'border-status-danger-border bg-status-danger-bg/50'
                  : 'border-status-warning-border bg-status-warning-bg/50'
              )}
            >
              <ShieldAlert
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  al.urgent ? 'text-status-danger-text' : 'text-status-warning-text'
                )}
              />
              <div>
                <p className="text-xs sm:text-sm font-semibold text-creora-text">
                  {al.title}
                </p>
                <p className="text-xs text-creora-muted">{al.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Abas e filtros */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex rounded-xl border border-creora-border bg-creora-bg p-1 self-start">
              <button
                type="button"
                onClick={() => setActiveTab('contratos')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'contratos'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                Contratos ({contracts.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('documentos')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'documentos'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <Paperclip className="h-3.5 w-3.5" />
                Arquivos e anexos ({attachments.length})
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 flex-1 lg:max-w-2xl">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Pesquisar..."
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

              <Select
                aria-label="Filtrar por marca"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'Todas as marcas' },
                  ...brands.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />

              {activeTab === 'documentos' && (
                <Select
                  aria-label="Filtrar por tipo de documento"
                  value={docTypeFilter}
                  onChange={(e) => setDocTypeFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'Todos os tipos' },
                    ...(Object.keys(ATTACHMENT_TYPE_LABELS) as AttachmentType[]).map(
                      (k) => ({ value: k, label: ATTACHMENT_TYPE_LABELS[k] })
                    ),
                  ]}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando contratos e documentos...</p>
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
      ) : activeTab === 'contratos' ? (
        contracts.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Nenhum contrato cadastrado"
            description="Registre seus contratos para acompanhar prazos, exclusividade, limite de revisões e direitos de uso de imagem."
            action={
              <Button
                onClick={() => {
                  if (!hasContracts) {
                    openUpgradeModal({
                      title: 'Gestão de contratos é exclusiva do Creator Pro',
                      description:
                        'Controle vencimentos contratuais e direitos de uso de imagem com o plano Creator Pro. Seus contratos já cadastrados continuam visíveis.',
                      recommendedSlug: 'creator_pro',
                    })
                    return
                  }
                  setEditingContract(null)
                  setContractFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4" />
                Cadastrar primeiro contrato
              </Button>
            }
          />
        ) : filteredContracts.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Nenhum contrato encontrado"
            description="Ajuste a busca ou o filtro de marca."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredContracts.map((contract) => {
              const linkedFiles = attachments.filter(
                (a) => a.contract_id === contract.id
              )
              return (
                <Card
                  key={contract.id}
                  className="flex flex-col justify-between transition-colors hover:border-creora-lilac"
                >
                  <CardContent className="p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="font-heading text-base font-semibold text-creora-text">
                          {contract.title}
                        </h3>
                        <p className="text-xs text-creora-muted">
                          <Link
                            to={`/marcas/${contract.brand_id}`}
                            className="font-medium text-creora-purple hover:underline"
                          >
                            {contract.brands?.name ?? 'Marca'}
                          </Link>
                          {contract.campaigns && (
                            <>
                              {' • '}
                              <Link
                                to={`/campanhas/${contract.campaigns.id}`}
                                className="hover:text-creora-purple hover:underline"
                              >
                                {contract.campaigns.name}
                              </Link>
                            </>
                          )}
                        </p>
                      </div>

                      <Badge variant={CONTRACT_STATUS_TONE[contract.status]}>
                        {CONTRACT_STATUS_LABELS[contract.status]}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-creora-bg/70 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] text-creora-muted">Início</p>
                        <p className="font-medium text-creora-text">
                          {contract.start_date ? formatDate(contract.start_date) : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-creora-muted">Término</p>
                        <p className="font-medium text-creora-text">
                          {contract.end_date ? formatDate(contract.end_date) : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-creora-muted">Uso de imagem</p>
                        <p className="font-medium text-creora-text">
                          {contract.image_rights_end_date
                            ? formatDate(contract.image_rights_end_date)
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-creora-muted">Revisões</p>
                        <p className="font-medium text-creora-text">
                          {contract.max_revisions}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant={contract.has_exclusivity ? 'warning' : 'default'}>
                        {contract.has_exclusivity
                          ? 'Com exclusividade'
                          : 'Sem exclusividade'}
                      </Badge>
                      {contract.has_exclusivity && contract.exclusivity_details && (
                        <span className="text-creora-muted">
                          {contract.exclusivity_details}
                        </span>
                      )}
                    </div>

                    {linkedFiles.length > 0 && (
                      <div className="space-y-1.5 border-t border-creora-border pt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-creora-muted">
                          Arquivos vinculados ({linkedFiles.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {linkedFiles.map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => void handleOpenFile(file)}
                              disabled={openingFileId === file.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-creora-border bg-white px-2.5 py-1 text-xs font-medium text-creora-purple hover:bg-creora-lilac-light/40 cursor-pointer"
                            >
                              <Paperclip className="h-3 w-3" />
                              <span className="max-w-[180px] truncate">
                                {file.file_name}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>

                  <div className="flex items-center justify-between border-t border-creora-border bg-creora-bg/35 px-5 py-3 rounded-b-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        if (!hasContracts) {
                          openUpgradeModal({
                            title: 'Contratos e direitos de imagem são recursos Creator Pro',
                            description:
                              'Você pode visualizar e baixar documentos já salvos normalmente. Faça upgrade para o Creator Pro para anexar novos documentos.',
                            recommendedSlug: 'creator_pro',
                          })
                          return
                        }
                        setAttachContractId(contract.id)
                        setAttachFormOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-purple hover:underline cursor-pointer"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Anexar PDF / arquivo
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContract(contract)
                          setContractFormOpen(true)
                        }}
                        aria-label={`Editar ${contract.title}`}
                        className="rounded-lg p-1.5 text-creora-muted hover:bg-white hover:text-creora-text cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingContract(contract)}
                        aria-label={`Excluir ${contract.title}`}
                        className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )
      ) : attachments.length === 0 ? (
        <EmptyState
          icon={Paperclip}
          title="Nenhum arquivo anexado"
          description="Envie contratos assinados, briefings, referências, comprovantes de pagamento e arquivos de campanha protegidos."
          action={
            <Button
              onClick={() => {
                if (!hasContracts) {
                  openUpgradeModal({
                    title: 'Contratos e direitos de imagem são recursos Creator Pro',
                    description:
                      'Você pode visualizar e baixar documentos já salvos normalmente. Faça upgrade para o Creator Pro para anexar novos documentos.',
                    recommendedSlug: 'creator_pro',
                  })
                  return
                }
                setAttachContractId(undefined)
                setAttachFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Anexar primeiro arquivo
            </Button>
          }
        />
      ) : filteredAttachments.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhum arquivo encontrado"
          description="Ajuste a busca ou os filtros aplicados."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-creora-border p-4 sm:p-5">
            {filteredAttachments.map((att) => (
              <div
                key={att.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-creora-text">
                      {att.file_name}
                    </p>
                    <Badge variant="purple">
                      {ATTACHMENT_TYPE_LABELS[att.attachment_type]}
                    </Badge>
                  </div>
                  <p className="text-xs text-creora-muted">
                    {formatBytes(att.file_size)} • Enviado em{' '}
                    {formatDate(att.created_at)}
                    {att.brands ? ` • ${att.brands.name}` : ''}
                    {att.campaigns ? ` • ${att.campaigns.name}` : ''}
                    {att.contracts ? ` • ${att.contracts.title}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={openingFileId === att.id}
                    onClick={() => void handleOpenFile(att)}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir arquivo
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeletingAttachment(att)}
                    aria-label={`Excluir ${att.file_name}`}
                    className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ContractFormModal
        open={contractFormOpen}
        onClose={() => {
          setContractFormOpen(false)
          setEditingContract(null)
        }}
        contractToEdit={editingContract}
        onSaved={(saved) => {
          setContracts((prev) => {
            const exists = prev.some((c) => c.id === saved.id)
            return exists
              ? prev.map((c) => (c.id === saved.id ? saved : c))
              : [saved, ...prev]
          })
        }}
      />

      <AttachmentFormModal
        open={attachFormOpen}
        onClose={() => {
          setAttachFormOpen(false)
          setAttachContractId(undefined)
        }}
        defaultContractId={attachContractId}
        onUploaded={(att) => setAttachments((prev) => [att, ...prev])}
      />

      <ConfirmDialog
        open={Boolean(deletingContract)}
        onClose={() => setDeletingContract(null)}
        onConfirm={() => void handleConfirmDeleteContract()}
        isLoading={isDeletingContract}
        title="Excluir contrato"
        description={
          deletingContract
            ? `Tem certeza que deseja excluir "${deletingContract.title}"?`
            : ''
        }
      />

      <ConfirmDialog
        open={Boolean(deletingAttachment)}
        onClose={() => setDeletingAttachment(null)}
        onConfirm={() => void handleConfirmDeleteAttachment()}
        isLoading={isDeletingAttachment}
        title="Excluir documento"
        description={
          deletingAttachment
            ? `Remover permanentemente "${deletingAttachment.file_name}" do armazenamento privado?`
            : ''
        }
      />
    </div>
  )
}
