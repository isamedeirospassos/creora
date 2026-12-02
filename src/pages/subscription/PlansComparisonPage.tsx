import { ArrowLeft, Check, Crown, Minus, Sparkles } from 'lucide-react'
import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/Button'
import { Badge, Card, CardContent } from '@/components/ui/Card'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatCurrency } from '@/lib/formatters'
import { PLAN_CATALOG_DEFAULT } from '@/lib/planRules'
import { cn } from '@/lib/utils'
import type { BillingCycle, PlanSlug } from '@/types/database'

const COMPARISON_ROWS: Array<{
  label: string
  free: string | boolean
  creator: string | boolean
  creator_pro: string | boolean
}> = [
  { label: 'Marcas cadastradas', free: 'Até 2', creator: 'Ilimitadas', creator_pro: 'Ilimitadas' },
  { label: 'Campanhas ativas', free: 'Até 3', creator: 'Até 15', creator_pro: 'Ilimitadas' },
  { label: 'Entregáveis por campanha', free: 'Até 5 (básico)', creator: 'Até 20', creator_pro: 'Ilimitados' },
  { label: 'Dashboard de indicadores', free: 'Básico', creator: 'Completo', creator_pro: 'Avançado' },
  { label: 'Agenda e gravações', free: 'Básica', creator: 'Completa', creator_pro: 'Completa + lembretes' },
  { label: 'Controle financeiro e parcelas', free: 'Básico', creator: 'Completo', creator_pro: 'Completo' },
  { label: 'Gestão de permutas', free: false, creator: true, creator_pro: true },
  { label: 'Produtos recebidos', free: false, creator: true, creator_pro: true },
  { label: 'Banco de ideias e roteiros', free: false, creator: true, creator_pro: true },
  { label: 'Visualização Kanban completa', free: false, creator: false, creator_pro: true },
  { label: 'Gestão de contratos', free: false, creator: false, creator_pro: true },
  { label: 'Direitos de uso de imagem', free: false, creator: false, creator_pro: true },
  { label: 'Relatórios', free: false, creator: 'Básicos', creator_pro: 'Avançados' },
  { label: 'Exportação PDF e Excel', free: false, creator: false, creator_pro: true },
  { label: 'Notificações avançadas', free: false, creator: false, creator_pro: true },
]

function ComparisonCell({ value }: { value: string | boolean }) {
  if (typeof value === 'boolean') {
    return value ? (
      <Check className="mx-auto h-4 w-4 text-status-success-text" />
    ) : (
      <Minus className="mx-auto h-4 w-4 text-creora-muted/50" />
    )
  }
  return <span className="text-xs font-medium text-creora-text">{value}</span>
}

export function PlansComparisonPage() {
  const { user } = useAuth()
  const { plans, effectiveSlug, subscription, trialDaysRemaining } =
    useSubscription()
  const navigate = useNavigate()
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>('monthly')

  const orderedSlugs: PlanSlug[] = ['free', 'creator', 'creator_pro']

  const planCards = orderedSlugs.map((slug) => {
    const fromDb = plans.find((p) => p.slug === slug)
    const fallback = PLAN_CATALOG_DEFAULT[slug]
    return {
      slug,
      name: fromDb?.name ?? fallback.name,
      description: fromDb?.description ?? fallback.description,
      monthlyPrice: fromDb?.monthly_price ?? fallback.monthly_price,
      annualPrice: fromDb?.annual_price ?? fallback.annual_price,
      features: fromDb?.features ?? fallback.features,
    }
  })

  return (
    <div className={cn(!user && 'min-h-screen bg-creora-bg')}>
      {/* Barra pública quando não autenticada */}
      {!user && (
        <header className="border-b border-creora-border bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
            <Link to="/login">
              <Logo size="md" />
            </Link>
            <div className="flex items-center gap-2.5">
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Entrar
                </Button>
              </Link>
              <Link to="/cadastro">
                <Button size="sm">Testar 7 dias grátis</Button>
              </Link>
            </div>
          </div>
        </header>
      )}

      <div
        className={cn(
          'mx-auto max-w-6xl space-y-8',
          !user ? 'px-5 py-10 sm:px-8 sm:py-12' : 'py-2'
        )}
      >
        {user && (
          <Link
            to="/meu-plano"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-creora-muted hover:text-creora-text"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para Meu plano
          </Link>
        )}

        {/* Cabeçalho */}
        <div className="mx-auto max-w-2xl text-center space-y-3">
          <Badge variant="purple">
            <Sparkles className="h-3 w-3" />
            7 dias grátis do Creator Pro para novas contas
          </Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-creora-text">
            Escolha o plano ideal para sua carreira criativa
          </h1>
          <p className="text-sm leading-relaxed text-creora-muted">
            Feito para criadoras UGC, influenciadoras, afiliadas e produtoras de
            conteúdo que trabalham com marcas, campanhas e permutas.
          </p>

          {/* Seletor Mensal / Anual (futuro) */}
          <div className="inline-flex items-center rounded-xl border border-creora-border bg-white p-1">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                billingCycle === 'monthly'
                  ? 'bg-creora-purple text-white'
                  : 'text-creora-muted hover:text-creora-text'
              )}
            >
              Cobrança mensal
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                billingCycle === 'annual'
                  ? 'bg-creora-purple text-white'
                  : 'text-creora-muted hover:text-creora-text'
              )}
            >
              <span>Cobrança anual</span>
              <span className="rounded-full bg-creora-lilac-light px-1.5 py-0.5 text-[10px] font-semibold text-creora-purple">
                Em breve
              </span>
            </button>
          </div>
        </div>

        {/* 3 Planos lado a lado */}
        <div className="grid gap-6 lg:grid-cols-3 items-stretch">
          {planCards.map((plan) => {
            const isPro = plan.slug === 'creator_pro'
            const isCurrent = Boolean(user && effectiveSlug === plan.slug)
            const displayPrice =
              billingCycle === 'annual' && plan.annualPrice
                ? plan.annualPrice / 12
                : plan.monthlyPrice

            return (
              <Card
                key={plan.slug}
                className={cn(
                  'relative flex flex-col justify-between transition-all',
                  isPro
                    ? 'border-creora-purple shadow-[0_8px_28px_-10px_rgba(128,99,168,0.35)] ring-1 ring-creora-purple/25'
                    : 'border-creora-border',
                  isCurrent && 'bg-creora-lilac-light/15'
                )}
              >
                <CardContent className="p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-heading text-lg font-semibold text-creora-text">
                        {isPro && <Crown className="h-4 w-4 text-creora-purple" />}
                        {plan.name}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isPro && <Badge variant="purple">Mais completo</Badge>}
                        {isCurrent && (
                          <Badge variant="success">
                            {subscription?.status === 'trialing' && isPro
                              ? `Teste (${trialDaysRemaining}d)`
                              : 'Plano atual'}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-creora-muted">
                      {plan.description}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-heading text-3xl font-semibold text-creora-text">
                        {formatCurrency(displayPrice)}
                      </span>
                      <span className="text-xs text-creora-muted">/mês</span>
                    </div>
                    {billingCycle === 'annual' && plan.monthlyPrice > 0 && (
                      <p className="mt-1 text-[11px] text-creora-purple">
                        {formatCurrency(plan.annualPrice)}/ano (previsão de plano anual)
                      </p>
                    )}
                  </div>

                  <ul className="space-y-2.5 border-t border-creora-border pt-4 text-xs text-creora-text">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-creora-purple" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <div className="border-t border-creora-border p-6 pt-4">
                  {!user ? (
                    <Button
                      variant={isPro ? 'primary' : 'outline'}
                      className="w-full"
                      onClick={() => navigate('/cadastro')}
                    >
                      {isPro
                        ? 'Começar 7 dias grátis'
                        : `Começar no ${plan.name}`}
                    </Button>
                  ) : isCurrent ? (
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={() => navigate('/meu-plano')}
                    >
                      Gerenciar assinatura
                    </Button>
                  ) : (
                    <Button
                      variant={isPro ? 'primary' : 'outline'}
                      className="w-full"
                      onClick={() =>
                        navigate(
                          plan.slug === 'free'
                            ? '/meu-plano'
                            : `/meu-plano?upgrade=${plan.slug}&ciclo=${billingCycle}`
                        )
                      }
                    >
                      {plan.monthlyPrice >
                      PLAN_CATALOG_DEFAULT[effectiveSlug].monthly_price
                        ? `Fazer upgrade para ${plan.name}`
                        : `Mudar para ${plan.name}`}
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>

        {/* Tabela comparativa completa */}
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left border-collapse">
              <thead>
                <tr className="border-b border-creora-border bg-creora-bg/60">
                  <th className="px-5 py-3.5 font-heading text-xs font-semibold text-creora-text">
                    Comparativo detalhado
                  </th>
                  <th className="px-4 py-3.5 text-center font-heading text-xs font-semibold text-creora-text">
                    Free
                  </th>
                  <th className="px-4 py-3.5 text-center font-heading text-xs font-semibold text-creora-text">
                    Creator
                  </th>
                  <th className="px-4 py-3.5 text-center font-heading text-xs font-semibold text-creora-purple">
                    Creator Pro
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-creora-border">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-creora-bg/35">
                    <td className="px-5 py-3 text-xs text-creora-text">
                      {row.label}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ComparisonCell value={row.free} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ComparisonCell value={row.creator} />
                    </td>
                    <td className="px-4 py-3 text-center bg-creora-lilac-light/15">
                      <ComparisonCell value={row.creator_pro} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
