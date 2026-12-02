import {
  AlertCircle,
  ArrowUpRight,
  AtSign,
  Building2,
  Globe,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { BrandFormModal } from '@/components/brands/BrandFormModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatDate, getInitials } from '@/lib/formatters'
import { deleteBrand, listBrands } from '@/services/brandService'
import {
  BRAND_STATUS_CONFIG,
  type Brand,
  type BrandStatus,
} from '@/types/database'

const FILTER_TABS: Array<{ value: BrandStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'negotiation', label: 'Negociação' },
  { value: 'first_contact', label: 'Primeiro contato' },
  { value: 'prospecting', label: 'Prospecção' },
  { value: 'paused', label: 'Pausadas' },
  { value: 'ended', label: 'Encerradas' },
]

export function BrandsListPage() {
  const { user } = useAuth()
  const {
    checkLimit,
    effectivePlanName,
    openUpgradeModal,
    refreshSubscription,
  } = useSubscription()
  const [searchParams, setSearchParams] = useSearchParams()

  const [allBrands, setAllBrands] = React.useState<Brand[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [searchTerm, setSearchTerm] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState<BrandStatus | 'all'>('all')

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingBrand, setEditingBrand] = React.useState<Brand | null>(null)
  const [deletingBrand, setDeletingBrand] = React.useState<Brand | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const fetchAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await listBrands()
      setAllBrands(data)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar marcas.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  // Suporta abertura direta pelo link ?nova=1 do Onboarding ou Dashboard
  React.useEffect(() => {
    if (!isLoading && searchParams.get('nova') === '1') {
      const currentLimit = checkLimit('brands', allBrands.length)
      if (!currentLimit.allowed) {
        openUpgradeModal({
          title: `Limite de ${currentLimit.limit} marcas atingido`,
          description: `O plano ${effectivePlanName} permite cadastrar até ${currentLimit.limit} marcas. Seus dados existentes continuam salvos — faça upgrade para Creator para cadastrar marcas ilimitadas.`,
          recommendedSlug: 'creator',
        })
      } else {
        setEditingBrand(null)
        setFormOpen(true)
      }
      searchParams.delete('nova')
      setSearchParams(searchParams, { replace: true })
    }
  }, [isLoading, allBrands.length, checkLimit, effectivePlanName, openUpgradeModal, searchParams, setSearchParams])

  const filteredBrands = React.useMemo(() => {
    return allBrands.filter((brand) => {
      if (statusFilter !== 'all' && brand.status !== statusFilter) {
        return false
      }
      if (searchTerm.trim().length > 0) {
        const q = searchTerm.trim().toLowerCase()
        const matches = [
          brand.name,
          brand.segment,
          brand.contact_name,
          brand.contact_email,
          brand.instagram,
        ]
          .filter(Boolean)
          .some((val) => val!.toLowerCase().includes(q))
        return matches
      }
      return true
    })
  }, [allBrands, statusFilter, searchTerm])

  const countsByStatus = React.useMemo(() => {
    const counts: Record<string, number> = { all: allBrands.length }
    for (const b of allBrands) {
      counts[b.status] = (counts[b.status] ?? 0) + 1
    }
    return counts
  }, [allBrands])

  const brandLimit = checkLimit('brands', allBrands.length)

  const handleOpenNewBrand = () => {
    if (!brandLimit.allowed) {
      openUpgradeModal({
        title: `Limite de ${brandLimit.limit} marcas atingido`,
        description: `O plano ${effectivePlanName} permite cadastrar até ${brandLimit.limit} marcas. Seus dados existentes continuam salvos — faça upgrade para Creator para cadastrar marcas ilimitadas.`,
        recommendedSlug: 'creator',
      })
      return
    }
    setEditingBrand(null)
    setFormOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!user || !deletingBrand) return
    setIsDeleting(true)
    try {
      await deleteBrand(user.id, deletingBrand.id)
      setAllBrands((prev) => prev.filter((b) => b.id !== deletingBrand.id))
      void refreshSubscription()
      toast.success(`A marca "${deletingBrand.name}" foi excluída.`)
      setDeletingBrand(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir marca.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho de ações */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Marcas parceiras e prospecção
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Gerencie contatos comerciais, status de relacionamento e histórico por marca.
          </p>
        </div>

        <Button onClick={handleOpenNewBrand}>
          <Plus className="h-4 w-4" />
          Nova marca
        </Button>
      </div>

      {!isLoading && brandLimit.limit !== null && (brandLimit.nearLimit || !brandLimit.allowed) && (
        <PlanNoticeBanner
          tone={!brandLimit.allowed ? 'warning' : 'info'}
          badge={effectivePlanName}
          title={
            !brandLimit.allowed
              ? `Você atingiu o limite de ${brandLimit.limit} marcas do plano ${effectivePlanName}`
              : `Você já usou ${brandLimit.current} de ${brandLimit.limit} marcas disponíveis`
          }
          description="Suas marcas atuais continuam acessíveis. Para cadastrar marcas ilimitadas, faça upgrade para o plano Creator."
          actionLabel="Ver planos"
          actionTo="/meu-plano?upgrade=creator"
        />
      )}

      {/* Barra de Pesquisa + Filtros de Status */}
      <Card>
        <CardContent className="p-4 space-y-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar por nome da marca, segmento, contato, e-mail ou @instagram..."
              className="h-10 w-full rounded-xl border border-creora-border bg-creora-bg/60 pl-10 pr-9 text-sm text-creora-text placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none focus:ring-2 focus:ring-creora-purple/20"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-creora-muted hover:text-creora-text cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.value
              const count = countsByStatus[tab.value] ?? 0
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-creora-purple text-white shadow-xs'
                      : 'bg-creora-bg text-creora-muted hover:bg-creora-lilac-light/60 hover:text-creora-text'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-creora-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Conteúdo Principal */}
      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando marcas...</p>
        </div>
      ) : errorMessage ? (
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <AlertCircle className="mx-auto h-6 w-6 text-status-danger-text" />
            <p className="text-sm font-medium text-creora-text">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void fetchAll()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : allBrands.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Você ainda não cadastrou nenhuma marca"
          description="Adicione marcas parceiras ou marcas que você deseja prospectar para acompanhar negociações, campanhas, produtos e faturamento."
          action={
            <Button
              onClick={() => {
                setEditingBrand(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Cadastrar primeira marca
            </Button>
          }
        />
      ) : filteredBrands.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhuma marca corresponde aos filtros atuais"
          description="Tente ajustar o termo pesquisado ou selecionar outro status."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchTerm('')
                setStatusFilter('all')
              }}
            >
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredBrands.map((brand) => {
            const statusCfg = BRAND_STATUS_CONFIG[brand.status]
            return (
              <Card
                key={brand.id}
                className="group flex flex-col justify-between transition-all duration-150 hover:border-creora-lilac hover:shadow-md"
              >
                <CardContent className="p-5 space-y-4">
                  {/* Topo do Card */}
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to={`/marcas/${brand.id}`}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-creora-border bg-creora-lilac-light/55 font-heading text-sm font-semibold text-creora-purple">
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
                      <div className="min-w-0">
                        <h3 className="truncate font-heading text-base font-semibold text-creora-text group-hover:text-creora-purple transition-colors">
                          {brand.name}
                        </h3>
                        <p className="truncate text-xs text-creora-muted">
                          {brand.segment || 'Segmento não informado'}
                        </p>
                      </div>
                    </Link>

                    <Badge variant={statusCfg.badgeVariant} className="shrink-0">
                      {statusCfg.label}
                    </Badge>
                  </div>

                  {/* Informações Rápidas */}
                  <div className="space-y-1.5 text-xs text-creora-muted">
                    {brand.contact_name && (
                      <p className="truncate text-creora-text font-medium">
                        Contato: {brand.contact_name}
                      </p>
                    )}
                    {brand.contact_email && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                        <span className="truncate">{brand.contact_email}</span>
                      </p>
                    )}
                    {brand.contact_phone && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                        <span>{brand.contact_phone}</span>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {brand.instagram && (
                        <span className="inline-flex items-center gap-1 text-creora-text">
                          <AtSign className="h-3.5 w-3.5 text-creora-purple" />
                          {brand.instagram.replace(/^@/, '')}
                        </span>
                      )}
                      {brand.website && (
                        <span className="inline-flex items-center gap-1 text-creora-muted">
                          <Globe className="h-3.5 w-3.5" />
                          Site
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>

                {/* Rodapé do Card */}
                <div className="flex items-center justify-between border-t border-creora-border px-5 py-3 bg-creora-bg/35 rounded-b-2xl">
                  <span className="text-[11px] text-creora-muted">
                    {brand.first_contact_date
                      ? `1º contato: ${formatDate(brand.first_contact_date)}`
                      : `Criada em ${formatDate(brand.created_at)}`}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBrand(brand)
                        setFormOpen(true)
                      }}
                      aria-label={`Editar ${brand.name}`}
                      title="Editar marca"
                      className="rounded-lg p-1.5 text-creora-muted transition-colors hover:bg-white hover:text-creora-text cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBrand(brand)}
                      aria-label={`Excluir ${brand.name}`}
                      title="Excluir marca"
                      className="rounded-lg p-1.5 text-creora-muted transition-colors hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <Link
                      to={`/marcas/${brand.id}`}
                      className="ml-1 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-creora-purple border border-creora-border hover:border-creora-purple/40 transition-colors"
                    >
                      Detalhes
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal de Criação / Edição */}
      <BrandFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingBrand(null)
        }}
        brandToEdit={editingBrand}
        onSaved={(saved) => {
          setAllBrands((prev) => {
            const exists = prev.some((item) => item.id === saved.id)
            if (exists) {
              return prev.map((item) => (item.id === saved.id ? saved : item))
            }
            return [saved, ...prev]
          })
        }}
      />

      {/* Confirmação de Exclusão */}
      <ConfirmDialog
        open={Boolean(deletingBrand)}
        onClose={() => setDeletingBrand(null)}
        onConfirm={() => void handleConfirmDelete()}
        isLoading={isDeleting}
        title="Excluir marca"
        description={
          deletingBrand
            ? `Tem certeza que deseja excluir "${deletingBrand.name}"? Campanhas, produtos e contratos vinculados diretamente a esta marca também serão removidos permanentemente.`
            : ''
        }
      />
    </div>
  )
}
