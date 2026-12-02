import {
  AlertCircle,
  ExternalLink,
  FileSignature,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { IdeaFormModal } from '@/components/creative/IdeaFormModal'
import { ScriptFormModal } from '@/components/creative/ScriptFormModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { cn, toSafeExternalUrl } from '@/lib/utils'
import { listBrands } from '@/services/brandService'
import {
  deleteIdea,
  deleteScript,
  listIdeas,
  listScripts,
} from '@/services/creativeService'
import {
  type Brand,
  type Idea,
  IDEA_STATUS_LABELS,
  IDEA_STATUS_TONE,
  type Script,
  SCRIPT_STATUS_LABELS,
  SCRIPT_STATUS_TONE,
} from '@/types/database'

export function IdeasScriptsPage() {
  const { user } = useAuth()
  const { canUse, effectivePlanName, openUpgradeModal } = useSubscription()
  const hasIdeasScripts = canUse('ideas_scripts')
  const [activeTab, setActiveTab] = React.useState<'ideias' | 'roteiros'>('ideias')
  const [ideas, setIdeas] = React.useState<Idea[]>([])
  const [scripts, setScripts] = React.useState<Script[]>([])
  const [brands, setBrands] = React.useState<Brand[]>([])

  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [searchTerm, setSearchTerm] = React.useState('')
  const [brandFilter, setBrandFilter] = React.useState('all')

  // Modais de Ideia
  const [ideaFormOpen, setIdeaFormOpen] = React.useState(false)
  const [editingIdea, setEditingIdea] = React.useState<Idea | null>(null)
  const [deletingIdea, setDeletingIdea] = React.useState<Idea | null>(null)
  const [isDeletingIdea, setIsDeletingIdea] = React.useState(false)

  // Modais de Roteiro
  const [scriptFormOpen, setScriptFormOpen] = React.useState(false)
  const [editingScript, setEditingScript] = React.useState<Script | null>(null)
  const [convertFromIdea, setConvertFromIdea] = React.useState<Idea | null>(null)
  const [deletingScript, setDeletingScript] = React.useState<Script | null>(null)
  const [isDeletingScript, setIsDeletingScript] = React.useState(false)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [ideasData, scriptsData, brandsData] = await Promise.all([
        listIdeas(),
        listScripts(),
        listBrands(),
      ])
      setIdeas(ideasData)
      setScripts(scriptsData)
      setBrands(brandsData)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar ideias e roteiros.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filteredIdeas = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return ideas.filter((i) => {
      if (brandFilter !== 'all' && i.brand_id !== brandFilter) return false
      if (q) {
        const hay = `${i.title} ${i.category ?? ''} ${i.description ?? ''} ${i.brands?.name ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [ideas, brandFilter, searchTerm])

  const filteredScripts = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return scripts.filter((s) => {
      if (brandFilter !== 'all' && s.brand_id !== brandFilter) return false
      if (q) {
        const hay = `${s.title} ${s.hook ?? ''} ${s.body ?? ''} ${s.brands?.name ?? ''} ${s.campaigns?.name ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [scripts, brandFilter, searchTerm])

  const handleConfirmDeleteIdea = async () => {
    if (!user || !deletingIdea) return
    setIsDeletingIdea(true)
    try {
      await deleteIdea(user.id, deletingIdea.id)
      setIdeas((prev) => prev.filter((i) => i.id !== deletingIdea.id))
      toast.success('Ideia excluída.')
      setDeletingIdea(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir ideia.')
    } finally {
      setIsDeletingIdea(false)
    }
  }

  const handleConfirmDeleteScript = async () => {
    if (!user || !deletingScript) return
    setIsDeletingScript(true)
    try {
      await deleteScript(user.id, deletingScript.id)
      setScripts((prev) => prev.filter((s) => s.id !== deletingScript.id))
      toast.success('Roteiro excluído.')
      setDeletingScript(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir roteiro.')
    } finally {
      setIsDeletingScript(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Ideias e roteiros
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Capture referências criativas e transforme ideias em roteiros completos para suas campanhas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!hasIdeasScripts) {
                openUpgradeModal({
                  title: 'Banco de ideias e roteiros disponível no plano Creator',
                  description:
                    'Suas ideias e roteiros já salvos permanecem visíveis. Faça upgrade para o Creator para criar novos roteiros.',
                  recommendedSlug: 'creator',
                })
                return
              }
              setEditingScript(null)
              setConvertFromIdea(null)
              setScriptFormOpen(true)
            }}
          >
            <FileSignature className="h-4 w-4" />
            Novo roteiro
            {!hasIdeasScripts && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                Creator
              </span>
            )}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (!hasIdeasScripts) {
                openUpgradeModal({
                  title: 'Banco de ideias e roteiros disponível no plano Creator',
                  description:
                    'Suas ideias e roteiros já salvos permanecem visíveis. Faça upgrade para o Creator para registrar novas ideias.',
                  recommendedSlug: 'creator',
                })
                return
              }
              setEditingIdea(null)
              setIdeaFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Nova ideia
          </Button>
        </div>
      </div>

      {!hasIdeasScripts && (
        <PlanNoticeBanner
          tone="info"
          badge={effectivePlanName}
          title="Criação no Banco de ideias e roteiros disponível a partir do plano Creator"
          description="Todo o seu acervo já cadastrado permanece acessível para leitura. Faça upgrade para o Creator para adicionar novas ideias e roteiros."
          actionLabel="Fazer upgrade"
          actionTo="/meu-plano?upgrade=creator"
        />
      )}

      {/* Abas e filtros */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl border border-creora-border bg-creora-bg p-1">
              <button
                type="button"
                onClick={() => setActiveTab('ideias')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'ideias'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                Banco de ideias ({ideas.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('roteiros')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'roteiros'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <FileSignature className="h-3.5 w-3.5" />
                Roteiros ({scripts.length})
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 flex-1 sm:max-w-lg">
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
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando espaço criativo...</p>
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
      ) : activeTab === 'ideias' ? (
        ideas.length === 0 ? (
          <EmptyState
            icon={Lightbulb}
            title="Seu banco de ideias está vazio"
            description="Guarde referências, ganchos virais, links e formatos de vídeo para não perder inspiração."
            action={
              <Button
                onClick={() => {
                  if (!hasIdeasScripts) {
                    openUpgradeModal({
                      title: 'Banco de ideias e roteiros disponível no plano Creator',
                      description:
                        'Suas ideias e roteiros já salvos permanecem visíveis. Faça upgrade para o Creator para registrar novas ideias.',
                      recommendedSlug: 'creator',
                    })
                    return
                  }
                  setEditingIdea(null)
                  setIdeaFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4" />
                Salvar primeira ideia
              </Button>
            }
          />
        ) : filteredIdeas.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Nenhuma ideia encontrada"
            description="Ajuste a busca ou o filtro de marca."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredIdeas.map((idea) => (
              <Card
                key={idea.id}
                className="flex flex-col justify-between transition-colors hover:border-creora-lilac"
              >
                <CardContent className="p-5 space-y-3">
                  {idea.image_url && (
                    <div className="overflow-hidden rounded-xl border border-creora-border h-36 bg-creora-bg">
                      <img
                        src={idea.image_url}
                        alt={idea.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={IDEA_STATUS_TONE[idea.status]}>
                      {IDEA_STATUS_LABELS[idea.status]}
                    </Badge>
                    {idea.category && <Badge variant="default">{idea.category}</Badge>}
                  </div>

                  <h3 className="font-heading text-base font-semibold text-creora-text">
                    {idea.title}
                  </h3>

                  {idea.description && (
                    <p className="line-clamp-3 text-xs leading-relaxed text-creora-muted">
                      {idea.description}
                    </p>
                  )}

                  {(idea.brands || idea.campaigns || idea.reference_url) && (
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                      {idea.brands && (
                        <Link
                          to={`/marcas/${idea.brands.id}`}
                          className="font-medium text-creora-purple hover:underline"
                        >
                          {idea.brands.name}
                        </Link>
                      )}
                      {idea.campaigns && (
                        <Link
                          to={`/campanhas/${idea.campaigns.id}`}
                          className="text-creora-muted hover:text-creora-purple hover:underline"
                        >
                          • {idea.campaigns.name}
                        </Link>
                      )}
                      {toSafeExternalUrl(idea.reference_url) && (
                        <a
                          href={toSafeExternalUrl(idea.reference_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-creora-purple hover:underline"
                        >
                          Referência <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                </CardContent>

                <div className="flex items-center justify-between border-t border-creora-border bg-creora-bg/35 px-5 py-3 rounded-b-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingScript(null)
                      setConvertFromIdea(idea)
                      setScriptFormOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-purple hover:underline cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Transformar em roteiro
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIdea(idea)
                        setIdeaFormOpen(true)
                      }}
                      aria-label={`Editar ${idea.title}`}
                      className="rounded-lg p-1.5 text-creora-muted hover:bg-white hover:text-creora-text cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingIdea(idea)}
                      aria-label={`Excluir ${idea.title}`}
                      className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : scripts.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Nenhum roteiro criado ainda"
          description="Crie roteiros com gancho inicial, desenvolvimento, benefícios, CTA, legenda e hashtags."
          action={
            <Button
              onClick={() => {
                if (!hasIdeasScripts) {
                  openUpgradeModal({
                    title: 'Banco de ideias e roteiros disponível no plano Creator',
                    description:
                      'Suas ideias e roteiros já salvos permanecem visíveis. Faça upgrade para o Creator para criar novos roteiros.',
                    recommendedSlug: 'creator',
                  })
                  return
                }
                setEditingScript(null)
                setConvertFromIdea(null)
                setScriptFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Criar primeiro roteiro
            </Button>
          }
        />
      ) : filteredScripts.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nenhum roteiro encontrado"
          description="Ajuste a busca ou o filtro de marca."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredScripts.map((script) => (
            <Card
              key={script.id}
              className="flex flex-col justify-between transition-colors hover:border-creora-lilac"
            >
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-semibold text-creora-text">
                      {script.title}
                    </h3>
                    <p className="text-xs text-creora-muted">
                      {script.brands?.name ?? 'Sem marca'}
                      {script.campaigns ? ` • ${script.campaigns.name}` : ''}
                    </p>
                  </div>
                  <Badge variant={SCRIPT_STATUS_TONE[script.status]}>
                    {SCRIPT_STATUS_LABELS[script.status]}
                  </Badge>
                </div>

                {script.hook && (
                  <div className="rounded-xl bg-creora-lilac-light/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-creora-purple">
                      Gancho inicial
                    </p>
                    <p className="mt-0.5 text-xs text-creora-text whitespace-pre-line">
                      {script.hook}
                    </p>
                  </div>
                )}

                {script.body && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-creora-muted">
                      Desenvolvimento
                    </p>
                    <p className="mt-0.5 line-clamp-4 text-xs leading-relaxed text-creora-text whitespace-pre-line">
                      {script.body}
                    </p>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2 text-xs">
                  {script.product_benefits && (
                    <div className="rounded-xl bg-creora-bg/70 p-2.5">
                      <p className="text-[11px] font-semibold text-creora-muted">
                        Benefícios
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-creora-text">
                        {script.product_benefits}
                      </p>
                    </div>
                  )}
                  {script.cta && (
                    <div className="rounded-xl bg-creora-bg/70 p-2.5">
                      <p className="text-[11px] font-semibold text-creora-muted">CTA</p>
                      <p className="mt-0.5 line-clamp-2 text-creora-text">
                        {script.cta}
                      </p>
                    </div>
                  )}
                </div>

                {(script.caption || script.hashtags) && (
                  <div className="border-t border-creora-border pt-2.5 text-xs text-creora-muted space-y-1">
                    {script.caption && (
                      <p className="line-clamp-2">
                        <strong className="text-creora-text">Legenda:</strong>{' '}
                        {script.caption}
                      </p>
                    )}
                    {script.hashtags && (
                      <p className="font-medium text-creora-purple">
                        {script.hashtags}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>

              <div className="flex items-center justify-between border-t border-creora-border bg-creora-bg/35 px-5 py-3 rounded-b-2xl">
                <span className="text-[11px] text-creora-muted">
                  {script.ideas ? `Origem: ${script.ideas.title}` : 'Roteiro autoral'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConvertFromIdea(null)
                      setEditingScript(script)
                      setScriptFormOpen(true)
                    }}
                    aria-label={`Editar ${script.title}`}
                    className="rounded-lg p-1.5 text-creora-muted hover:bg-white hover:text-creora-text cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingScript(script)}
                    aria-label={`Excluir ${script.title}`}
                    className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <IdeaFormModal
        open={ideaFormOpen}
        onClose={() => {
          setIdeaFormOpen(false)
          setEditingIdea(null)
        }}
        ideaToEdit={editingIdea}
        onSaved={(saved) => {
          setIdeas((prev) => {
            const exists = prev.some((i) => i.id === saved.id)
            return exists
              ? prev.map((i) => (i.id === saved.id ? saved : i))
              : [saved, ...prev]
          })
        }}
      />

      <ScriptFormModal
        open={scriptFormOpen}
        onClose={() => {
          setScriptFormOpen(false)
          setEditingScript(null)
          setConvertFromIdea(null)
        }}
        scriptToEdit={editingScript}
        fromIdea={convertFromIdea}
        onSaved={(saved, sourceIdeaId) => {
          setScripts((prev) => {
            const exists = prev.some((s) => s.id === saved.id)
            return exists
              ? prev.map((s) => (s.id === saved.id ? saved : s))
              : [saved, ...prev]
          })
          if (sourceIdeaId) {
            setIdeas((prev) =>
              prev.map((i) =>
                i.id === sourceIdeaId
                  ? { ...i, status: 'converted_to_script' }
                  : i
              )
            )
            setActiveTab('roteiros')
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingIdea)}
        onClose={() => setDeletingIdea(null)}
        onConfirm={() => void handleConfirmDeleteIdea()}
        isLoading={isDeletingIdea}
        title="Excluir ideia"
        description={deletingIdea ? `Excluir a ideia "${deletingIdea.title}"?` : ''}
      />

      <ConfirmDialog
        open={Boolean(deletingScript)}
        onClose={() => setDeletingScript(null)}
        onConfirm={() => void handleConfirmDeleteScript()}
        isLoading={isDeletingScript}
        title="Excluir roteiro"
        description={
          deletingScript ? `Excluir o roteiro "${deletingScript.title}"?` : ''
        }
      />
    </div>
  )
}
