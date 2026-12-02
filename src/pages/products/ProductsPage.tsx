import {
  AlertCircle,
  CalendarPlus,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { EventFormModal } from '@/components/agenda/EventFormModal'
import { ProductFormModal } from '@/components/products/ProductFormModal'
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
import { cn } from '@/lib/utils'
import { listBrands } from '@/services/brandService'
import {
  deleteProduct,
  listProducts,
  updateProductStatus,
} from '@/services/productsService'
import {
  type Brand,
  type Product,
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_TONE,
  type ProductStatus,
} from '@/types/database'

const STATUS_KEYS = Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]

export function ProductsPage() {
  const { user } = useAuth()
  const { canUse, effectivePlanName, openUpgradeModal } = useSubscription()
  const hasProducts = canUse('products')
  const [products, setProducts] = React.useState<Product[]>([])
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const [searchTerm, setSearchTerm] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [brandFilter, setBrandFilter] = React.useState('all')

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Product | null>(null)
  const [deleting, setDeleting] = React.useState<Product | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  // Agendar gravação direta para um produto recebido
  const [scheduleForProduct, setScheduleForProduct] =
    React.useState<Product | null>(null)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [prodData, brandData] = await Promise.all([listProducts(), listBrands()])
      setProducts(prodData)
      setBrands(brandData)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar produtos.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (brandFilter !== 'all' && p.brand_id !== brandFilter) return false
      if (q) {
        const hay = `${p.name} ${p.brands?.name ?? ''} ${p.campaigns?.name ?? ''} ${p.tracking_code ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [products, statusFilter, brandFilter, searchTerm])

  const handleStatusChange = async (product: Product, nextStatus: ProductStatus) => {
    if (!user || product.status === nextStatus) return
    const prevStatus = product.status
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p))
    )
    try {
      await updateProductStatus(user.id, product.id, nextStatus)
      toast.success(`Status: ${PRODUCT_STATUS_LABELS[nextStatus]}`)
    } catch (err) {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: prevStatus } : p))
      )
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!user || !deleting) return
    setIsDeleting(true)
    try {
      await deleteProduct(user.id, deleting.id)
      setProducts((prev) => prev.filter((p) => p.id !== deleting.id))
      toast.success(`Produto "${deleting.name}" excluído.`)
      setDeleting(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir produto.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Produtos recebidos
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Controle envios, rastreamento, recebimentos e prazos de gravação dos produtos das marcas.
          </p>
        </div>

        <Button
          onClick={() => {
            if (!hasProducts) {
              openUpgradeModal({
                title: 'Produtos recebidos e permutas estão no plano Creator',
                description:
                  'Seus produtos já cadastrados continuam disponíveis. Faça upgrade para o Creator para cadastrar novos envios e rastreamentos.',
                recommendedSlug: 'creator',
              })
              return
            }
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus className="h-4 w-4" />
          Novo produto
          {!hasProducts && (
            <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              <Sparkles className="h-2.5 w-2.5" />
              Creator
            </span>
          )}
        </Button>
      </div>

      {!hasProducts && (
        <PlanNoticeBanner
          tone="info"
          badge={effectivePlanName}
          title="Cadastro de novos produtos recebidos disponível a partir do plano Creator"
          description="Você continua podendo consultar os produtos já registrados. Assine o plano Creator ou Creator Pro para cadastrar novos produtos e rastreios."
          actionLabel="Fazer upgrade"
          actionTo="/meu-plano?upgrade=creator"
        />
      )}

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar produto, marca ou rastreio..."
              className="h-10 w-full rounded-xl border border-creora-border bg-creora-bg/60 pl-10 pr-8 text-sm placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none focus:ring-2 focus:ring-creora-purple/20"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-creora-muted hover:text-creora-text cursor-pointer"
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

          <Select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os status' },
              ...STATUS_KEYS.map((k) => ({
                value: k,
                label: PRODUCT_STATUS_LABELS[k],
              })),
            ]}
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando produtos...</p>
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
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nenhum produto cadastrado"
          description="Registre os produtos enviados pelas marcas (vinculados ou não a uma campanha) para acompanhar rastreio e prazos de entrega."
          action={
            <Button
              onClick={() => {
                if (!hasProducts) {
                  openUpgradeModal({
                    title: 'Produtos recebidos e permutas estão no plano Creator',
                    description:
                      'Seus produtos já cadastrados continuam disponíveis. Faça upgrade para o Creator para cadastrar novos envios e rastreamentos.',
                    recommendedSlug: 'creator',
                  })
                  return
                }
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Cadastrar primeiro produto
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhum produto encontrado"
          description="Ajuste os filtros ou o termo pesquisado."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => {
            const dueDiff = diffDaysFromToday(product.content_due_date)
            const isContentOverdue =
              dueDiff !== null &&
              dueDiff < 0 &&
              !['content_produced', 'finished'].includes(product.status)

            return (
              <Card
                key={product.id}
                className="flex flex-col justify-between transition-colors hover:border-creora-lilac"
              >
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-creora-border bg-creora-lilac-light/50 font-heading text-sm font-semibold text-creora-purple">
                      {product.photo_url ? (
                        <img
                          src={product.photo_url}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(product.name)
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-heading text-base font-semibold text-creora-text leading-snug">
                          {product.name}
                        </h3>
                      </div>
                      <p className="text-xs text-creora-muted">
                        <Link
                          to={`/marcas/${product.brand_id}`}
                          className="font-medium text-creora-purple hover:underline"
                        >
                          {product.brands?.name ?? 'Marca'}
                        </Link>
                        {product.campaigns && (
                          <>
                            {' • '}
                            <Link
                              to={`/campanhas/${product.campaigns.id}`}
                              className="hover:text-creora-purple hover:underline"
                            >
                              {product.campaigns.name}
                            </Link>
                          </>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <Badge variant={PRODUCT_STATUS_TONE[product.status]}>
                          {PRODUCT_STATUS_LABELS[product.status]}
                        </Badge>
                        {isContentOverdue && (
                          <Badge variant="danger">Prazo vencido</Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-creora-bg/65 p-3 text-xs">
                    <div>
                      <p className="text-[11px] text-creora-muted">Valor estimado</p>
                      <p className="font-semibold text-creora-text">
                        {product.estimated_value > 0
                          ? formatCurrency(product.estimated_value)
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-creora-muted">Prazo conteúdo</p>
                      <p
                        className={cn(
                          'font-medium',
                          isContentOverdue
                            ? 'text-status-danger-text'
                            : 'text-creora-text'
                        )}
                      >
                        {product.content_due_date
                          ? formatDate(product.content_due_date)
                          : '—'}
                      </p>
                    </div>
                    {product.tracking_code && (
                      <div className="col-span-2 flex items-center gap-1.5 pt-1 border-t border-creora-border/70">
                        <Truck className="h-3.5 w-3.5 text-creora-purple shrink-0" />
                        <span className="truncate font-mono text-[11px] text-creora-text">
                          {product.tracking_code}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <select
                      value={product.status}
                      onChange={(e) =>
                        void handleStatusChange(
                          product,
                          e.target.value as ProductStatus
                        )
                      }
                      aria-label={`Alterar status de ${product.name}`}
                      className="h-9 w-full rounded-xl border border-creora-border bg-white px-3 text-xs text-creora-text focus:border-creora-purple focus:outline-none"
                    >
                      {STATUS_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {PRODUCT_STATUS_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                </CardContent>

                <div className="flex items-center justify-between border-t border-creora-border bg-creora-bg/35 px-5 py-3 rounded-b-2xl">
                  <button
                    type="button"
                    onClick={() => setScheduleForProduct(product)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-purple hover:underline cursor-pointer"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Agendar gravação
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(product)
                        setFormOpen(true)
                      }}
                      aria-label={`Editar ${product.name}`}
                      className="rounded-lg p-1.5 text-creora-muted hover:bg-white hover:text-creora-text cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(product)}
                      aria-label={`Excluir ${product.name}`}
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
      )}

      <ProductFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        productToEdit={editing}
        onSaved={(saved) => {
          setProducts((prev) => {
            const exists = prev.some((p) => p.id === saved.id)
            return exists
              ? prev.map((p) => (p.id === saved.id ? saved : p))
              : [saved, ...prev]
          })
        }}
      />

      <EventFormModal
        open={Boolean(scheduleForProduct)}
        onClose={() => setScheduleForProduct(null)}
        defaultBrandId={scheduleForProduct?.brand_id}
        defaultCampaignId={scheduleForProduct?.campaign_id ?? undefined}
        defaultDate={scheduleForProduct?.content_due_date ?? undefined}
        onSaved={() => {
          toast.success('Gravação adicionada à sua agenda!')
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleConfirmDelete()}
        isLoading={isDeleting}
        title="Excluir produto"
        description={
          deleting
            ? `Tem certeza que deseja excluir "${deleting.name}"?`
            : ''
        }
      />
    </div>
  )
}
