import { ArrowRight, Check, Crown, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import type { UpgradeModalPayload } from '@/contexts/SubscriptionContext'
import { formatCurrency } from '@/lib/formatters'
import { PLAN_CATALOG_DEFAULT } from '@/lib/planRules'
import type { PlanSlug, SubscriptionPlan } from '@/types/database'

interface UpgradePromptModalProps {
  payload: UpgradeModalPayload | null
  currentSlug: PlanSlug
  plans: SubscriptionPlan[]
  onClose: () => void
}

export function UpgradePromptModal({
  payload,
  currentSlug,
  plans,
  onClose,
}: UpgradePromptModalProps) {
  const navigate = useNavigate()

  if (!payload) return null

  const getPrice = (slug: PlanSlug) =>
    plans.find((p) => p.slug === slug)?.monthly_price ??
    PLAN_CATALOG_DEFAULT[slug].monthly_price

  const recommended = payload.recommendedSlug ?? (currentSlug === 'free' ? 'creator' : 'creator_pro')

  const cards: Array<{
    slug: Exclude<PlanSlug, 'free'>
    name: string
    price: number
    highlights: string[]
    isPro?: boolean
  }> = [
    {
      slug: 'creator',
      name: 'Creator',
      price: getPrice('creator'),
      highlights: [
        'Marcas ilimitadas',
        'Até 15 campanhas ativas',
        'Produtos, ideias e roteiros',
        'Financeiro completo e permutas',
      ],
    },
    {
      slug: 'creator_pro',
      name: 'Creator Pro',
      price: getPrice('creator_pro'),
      isPro: true,
      highlights: [
        'Campanhas e entregáveis ilimitados',
        'Kanban completo',
        'Contratos e direitos de imagem',
        'Relatórios avançados + Exportação PDF/Excel',
      ],
    },
  ]

  return (
    <Modal
      open={Boolean(payload)}
      onClose={onClose}
      title={payload.title}
      description={payload.description}
      maxWidthClassName="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((card) => {
            const isHighlighted = card.slug === recommended
            return (
              <div
                key={card.slug}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                  isHighlighted
                    ? 'border-creora-purple bg-creora-lilac-light/25'
                    : 'border-creora-border bg-white'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-heading text-base font-semibold text-creora-text">
                      {card.isPro ? (
                        <Crown className="h-4 w-4 text-creora-purple" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-creora-purple" />
                      )}
                      {card.name}
                    </span>
                    {isHighlighted && (
                      <Badge variant="purple">Recomendado</Badge>
                    )}
                  </div>

                  <p className="font-heading text-2xl font-semibold text-creora-text">
                    {formatCurrency(card.price)}
                    <span className="text-xs font-normal text-creora-muted">
                      /mês
                    </span>
                  </p>

                  <ul className="space-y-1.5 text-xs text-creora-text">
                    {card.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-creora-purple" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  type="button"
                  variant={isHighlighted ? 'primary' : 'outline'}
                  size="sm"
                  className="mt-4 w-full"
                  onClick={() => {
                    onClose()
                    navigate(`/meu-plano?upgrade=${card.slug}`)
                  }}
                >
                  Escolher {card.name}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )
          })}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-creora-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => {
              onClose()
              navigate('/planos')
            }}
            className="text-xs font-medium text-creora-purple hover:underline cursor-pointer"
          >
            Comparar todos os recursos dos 3 planos
          </button>

          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Agora não
          </Button>
        </div>
      </div>
    </Modal>
  )
}
