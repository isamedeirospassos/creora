import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpRight,
  Calendar,
  Check,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react'
import * as React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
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
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatCurrency, formatDate } from '@/lib/formatters'
import { PLAN_CATALOG_DEFAULT, PLAN_NAME_BY_SLUG } from '@/lib/planRules'
import { cn } from '@/lib/utils'
import {
  type CheckoutMode,
  cancelMySubscription,
  exportFullUserDataBackup,
  listMySubscriptionPayments,
  requestSubscriptionDowngrade,
  startGatewayCheckout,
} from '@/services/subscriptionService'
import {
  type BillingCycle,
  type PlanSlug,
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_STATUS_TONE,
  type SubscriptionPayment,
} from '@/types/database'

function UsageMeter({
  label,
  current,
  limit,
}: {
  label: string
  current: number
  limit: number | null
}) {
  const pct = limit ? Math.min(100, Math.round((current / limit) * 100)) : 0
  const isAtLimit = limit !== null && current >= limit
  const isNear = limit !== null && !isAtLimit && pct >= 80

  return (
    <div className="space-y-1.5 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-creora-text">{label}</span>
        <span
          className={cn(
            'font-semibold',
            isAtLimit
              ? 'text-status-danger-text'
              : isNear
                ? 'text-status-warning-text'
                : 'text-creora-purple'
          )}
        >
          {limit === null ? `${current} • Ilimitado` : `${current} / ${limit}`}
        </span>
      </div>
      {limit !== null ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-creora-lilac-light">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              isAtLimit
                ? 'bg-status-danger-text'
                : isNear
                  ? 'bg-status-warning-text'
                  : 'bg-creora-purple'
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="text-[11px] text-creora-muted">Sem restrição de quantidade</p>
      )}
    </div>
  )
}

export function MyPlanPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    plans,
    subscription,
    effectiveSlug,
    effectivePlanName,
    limits,
    usage,
    trialDaysRemaining,
    isLoading,
    refreshSubscription,
  } = useSubscription()

  const [payments, setPayments] = React.useState<SubscriptionPayment[]>([])
  const [loadingPayments, setLoadingPayments] = React.useState(true)
  const [isExportingBackup, setIsExportingBackup] = React.useState(false)

  // Ações de Upgrade / Downgrade / Cancelamento
  const [checkoutLoadingKey, setCheckoutLoadingKey] =
    React.useState<string | null>(null)
  const [gatewayNotice, setGatewayNotice] = React.useState<string | null>(null)
  const [downgradeTarget, setDowngradeTarget] = React.useState<PlanSlug | null>(
    null
  )
  const [isDowngrading, setIsDowngrading] = React.useState(false)
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false)
  const [isCanceling, setIsCanceling] = React.useState(false)

  const loadPayments = React.useCallback(async () => {
    setLoadingPayments(true)
    try {
      setPayments(await listMySubscriptionPayments())
    } catch {
      setPayments([])
    } finally {
      setLoadingPayments(false)
    }
  }, [])

  React.useEffect(() => {
    void loadPayments()
  }, [loadPayments])

  const handleUpgrade = React.useCallback(
    async (
      targetSlug: Exclude<PlanSlug, 'free'>,
      cycle: BillingCycle = 'monthly',
      checkoutMode: CheckoutMode = 'subscription'
    ) => {
      const loadingKey = `${targetSlug}:${checkoutMode}`
      setCheckoutLoadingKey(loadingKey)
      try {
        const res = await startGatewayCheckout({
          planSlug: targetSlug,
          billingCycle: cycle,
          checkoutMode,
        })
        if (res.requiresGatewaySetup) {
          setGatewayNotice(res.message)
          return
        }
        if (res.checkoutUrl) {
          toast.success(res.message)
          window.location.assign(res.checkoutUrl)
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : 'Não foi possível iniciar o checkout.'
        )
      } finally {
        setCheckoutLoadingKey(null)
      }
    },
    []
  )

  // Tratar retorno do checkout ou ?upgrade=creator_pro
  React.useEffect(() => {
    const checkoutState = searchParams.get('checkout')
    const upgradeParam = searchParams.get('upgrade')

    if (checkoutState === 'sucesso') {
      toast.success(
        'Pagamento enviado! Assim que o gateway confirmar, seu plano será atualizado.'
      )
      void refreshSubscription()
      void loadPayments()
      searchParams.delete('checkout')
      setSearchParams(searchParams, { replace: true })
    } else if (checkoutState === 'pendente') {
      toast.info(
        'Pagamento pendente de confirmação (Pix ou boleto). Seu plano será liberado automaticamente assim que o Mercado Pago confirmar.'
      )
      void refreshSubscription()
      void loadPayments()
      searchParams.delete('checkout')
      setSearchParams(searchParams, { replace: true })
    } else if (checkoutState === 'cancelado') {
      toast.info('Checkout cancelado. Nenhuma cobrança foi realizada.')
      searchParams.delete('checkout')
      setSearchParams(searchParams, { replace: true })
    } else if (upgradeParam === 'creator' || upgradeParam === 'creator_pro') {
      const mode = searchParams.get('modo')
      const cycle =
        searchParams.get('ciclo') === 'annual' ? 'annual' : 'monthly'
      searchParams.delete('upgrade')
      searchParams.delete('ciclo')
      searchParams.delete('modo')
      setSearchParams(searchParams, { replace: true })
      if (mode === 'pix' || mode === 'subscription') {
        void handleUpgrade(upgradeParam, cycle, mode)
      } else {
        toast.info(
          `Escolha abaixo se prefere assinar o plano ${PLAN_NAME_BY_SLUG[upgradeParam]} no Cartão ou pagar 1 mês com Pix.`
        )
      }
    }
  }, [
    searchParams,
    setSearchParams,
    refreshSubscription,
    loadPayments,
    handleUpgrade,
  ])

  const handleConfirmDowngrade = async () => {
    if (!downgradeTarget) return
    setIsDowngrading(true)
    try {
      await requestSubscriptionDowngrade(downgradeTarget)
      await refreshSubscription()
      toast.success(
        subscription?.status === 'trialing' && downgradeTarget === 'free'
          ? 'Plano alterado para Free. Seus dados continuam preservados.'
          : `Downgrade para ${PLAN_NAME_BY_SLUG[downgradeTarget]} agendado para o próximo ciclo.`
      )
      setDowngradeTarget(null)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao solicitar downgrade.'
      )
    } finally {
      setIsDowngrading(false)
    }
  }

  const handleConfirmCancel = async () => {
    setIsCanceling(true)
    try {
      await cancelMySubscription()
      await refreshSubscription()
      toast.success(
        'Assinatura cancelada. Nenhum dado seu foi apagado.'
      )
      setCancelDialogOpen(false)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao cancelar assinatura.'
      )
    } finally {
      setIsCanceling(false)
    }
  }

  const handleExportBackup = async () => {
    setIsExportingBackup(true)
    try {
      await exportFullUserDataBackup()
      toast.success('Backup completo exportado com sucesso!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao exportar seus dados.'
      )
    } finally {
      setIsExportingBackup(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3">
        <Spinner className="h-6 w-6" />
        <p className="text-sm text-creora-muted">Carregando sua assinatura...</p>
      </div>
    )
  }

  const currentPlanDef =
    plans.find((p) => p.slug === effectiveSlug) ??
    PLAN_CATALOG_DEFAULT[effectiveSlug]

  const isTrialing = subscription?.status === 'trialing'
  const isPastDue = subscription?.status === 'past_due'
  const renewalDate = isTrialing
    ? subscription?.trial_ends_at
    : subscription?.current_period_end

  const availableUpgrades: Array<{
    slug: Exclude<PlanSlug, 'free'>
    name: string
    price: number
  }> = [
    ...(effectiveSlug === 'free' || isTrialing
      ? [
          {
            slug: 'creator' as const,
            name: 'Creator',
            price:
              plans.find((p) => p.slug === 'creator')?.monthly_price ??
              PLAN_CATALOG_DEFAULT.creator.monthly_price,
          },
        ]
      : []),
    ...(effectiveSlug !== 'creator_pro' || isTrialing
      ? [
          {
            slug: 'creator_pro' as const,
            name: 'Creator Pro',
            price:
              plans.find((p) => p.slug === 'creator_pro')?.monthly_price ??
              PLAN_CATALOG_DEFAULT.creator_pro.monthly_price,
          },
        ]
      : []),
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Meu plano e assinatura
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Gerencie seu plano, consumo dos limites, renovação e histórico de cobranças.
          </p>
        </div>

        <Link to="/planos">
          <Button variant="outline" size="sm">
            Comparar planos
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {/* Aviso de pagamento pendente */}
      {isPastDue && (
        <div className="flex items-start gap-3 rounded-2xl border border-status-danger-border bg-status-danger-bg/60 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-danger-text" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-creora-text">
              Existe um pagamento pendente na sua assinatura
            </p>
            <p className="text-xs text-creora-muted">
              Regularize o pagamento junto ao provedor para manter os recursos do seu plano ativos. Seus dados continuam salvos.
            </p>
          </div>
        </div>
      )}

      {/* Aviso de trial gratuito */}
      {isTrialing && (
        <div className="flex flex-col gap-3 rounded-2xl border border-creora-lilac bg-creora-lilac-light/35 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-creora-purple" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-creora-text">
                Você está no teste gratuito do Creator Pro ({trialDaysRemaining}{' '}
                {trialDaysRemaining === 1 ? 'dia restante' : 'dias restantes'})
              </p>
              <p className="text-xs text-creora-muted">
                Aproveite todos os recursos avançados até{' '}
                {formatDate(subscription?.trial_ends_at)}. Ao final, sem assinatura paga, sua conta passa automaticamente para o plano Free sem perder nenhum dado.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Resumo do Plano Atual */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Crown className="h-4 w-4 text-creora-purple" />
              <CardTitle className="text-lg">
                Plano {effectivePlanName}
              </CardTitle>
              {subscription && (
                <Badge variant={SUBSCRIPTION_STATUS_TONE[subscription.status]}>
                  {SUBSCRIPTION_STATUS_LABELS[subscription.status]}
                </Badge>
              )}
            </div>
            <CardDescription>{currentPlanDef.description}</CardDescription>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-heading text-2xl font-semibold text-creora-text">
              {formatCurrency(currentPlanDef.monthly_price)}
              <span className="text-xs font-normal text-creora-muted">/mês</span>
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-creora-muted">
              <Calendar className="h-3.5 w-3.5" />
              {isTrialing
                ? `Teste termina em ${formatDate(renewalDate)}`
                : renewalDate
                  ? subscription?.cancel_at_period_end
                    ? `Acesso ativo até ${formatDate(renewalDate)}`
                    : `Renovação em ${formatDate(renewalDate)}`
                  : 'Sem renovação paga ativa'}
            </p>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {subscription?.scheduled_plan && (
            <div className="rounded-xl border border-status-warning-border bg-status-warning-bg/50 px-4 py-3 text-xs text-creora-text">
              Mudança programada: ao encerrar o ciclo atual, sua conta passará para o plano{' '}
              <strong>{subscription.scheduled_plan.name}</strong> sem apagar seus dados.
            </div>
          )}

          {/* Consumo atual dos limites */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-creora-muted">
              Consumo atual dos limites
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <UsageMeter
                label="Marcas cadastradas"
                current={usage.brandsCount}
                limit={limits.max_brands}
              />
              <UsageMeter
                label="Campanhas ativas"
                current={usage.activeCampaignsCount}
                limit={limits.max_active_campaigns}
              />
              <div className="space-y-1.5 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-creora-text">
                    Entregáveis / campanha
                  </span>
                  <span className="font-semibold text-creora-purple">
                    {limits.max_deliverables_per_campaign === null
                      ? 'Ilimitados'
                      : `Até ${limits.max_deliverables_per_campaign}`}
                  </span>
                </div>
                <p className="text-[11px] text-creora-muted">
                  Por campanha criada
                </p>
              </div>
            </div>
          </div>

          {/* Benefícios incluídos */}
          <div className="space-y-2.5 border-t border-creora-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-creora-muted">
              Benefícios incluídos no seu plano atual
            </p>
            <ul className="grid gap-2 sm:grid-cols-2 text-xs text-creora-text">
              {currentPlanDef.features.map((feat) => (
                <li key={feat} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Ações de Upgrade / Downgrade / Cancelamento */}
          <div className="flex flex-col gap-3 border-t border-creora-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {availableUpgrades.map((up) => (
                <React.Fragment key={up.slug}>
                  <Button
                    size="sm"
                    variant={up.slug === 'creator_pro' ? 'primary' : 'secondary'}
                    isLoading={checkoutLoadingKey === `${up.slug}:subscription`}
                    onClick={() => void handleUpgrade(up.slug, 'monthly', 'subscription')}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {isTrialing ? `Assinar ${up.name} (Cartão)` : `Upgrade ${up.name} (Cartão)`} ·{' '}
                    {formatCurrency(up.price)}/mês
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={checkoutLoadingKey === `${up.slug}:pix`}
                    onClick={() => void handleUpgrade(up.slug, 'monthly', 'pix')}
                  >
                    <QrCode className="h-3.5 w-3.5 text-creora-purple" />
                    Pagar {up.name} com Pix (1 mês)
                  </Button>
                </React.Fragment>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {effectiveSlug === 'creator_pro' && !isTrialing && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDowngradeTarget('creator')}
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" />
                  Downgrade para Creator
                </Button>
              )}

              {(effectiveSlug !== 'free' || isTrialing) &&
                !subscription?.cancel_at_period_end && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCancelDialogOpen(true)}
                  >
                    <XCircle className="h-3.5 w-3.5 text-status-danger-text" />
                    Cancelar assinatura
                  </Button>
                )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Portabilidade / Backup de dados */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-creora-purple" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-creora-text">
                Seus dados são sempre seus
              </p>
              <p className="text-xs text-creora-muted">
                Mesmo em caso de downgrade ou cancelamento, nada é apagado. Você pode consultar seus registros e exportar uma cópia completa quando quiser.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isExportingBackup}
            onClick={() => void handleExportBackup()}
            className="shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar backup (JSON)
          </Button>
        </CardContent>
      </Card>

      {/* Histórico de pagamentos da assinatura */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-creora-purple" />
            <CardTitle>Histórico de pagamentos</CardTitle>
          </div>
          <CardDescription>
            Cobranças confirmadas pelo gateway de pagamento (Mercado Pago, Asaas ou Stripe)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingPayments ? (
            <div className="flex justify-center py-6">
              <Spinner className="h-5 w-5" />
            </div>
          ) : payments.length === 0 ? (
            <EmptyState
              compact
              icon={CreditCard}
              title="Nenhuma cobrança registrada"
              description="Quando houver pagamentos de assinatura processados pelo gateway, os recibos e status aparecerão aqui."
            />
          ) : (
            <div className="divide-y divide-creora-border">
              {payments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-creora-text">
                      {formatCurrency(pay.amount)}
                    </p>
                    <p className="text-xs text-creora-muted">
                      {pay.paid_at
                        ? `Pago em ${formatDate(pay.paid_at)}`
                        : `Criado em ${formatDate(pay.created_at)}`}
                      {pay.payment_method ? ` • ${pay.payment_method}` : ''}
                      {pay.payment_provider ? ` • ${pay.payment_provider}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        pay.status === 'paid'
                          ? 'success'
                          : pay.status === 'failed'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {pay.status === 'paid'
                        ? 'Pago'
                        : pay.status === 'failed'
                          ? 'Recusado'
                          : pay.status === 'pending'
                            ? 'Pendente'
                            : pay.status}
                    </Badge>
                    {pay.invoice_url && (
                      <a
                        href={pay.invoice_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-creora-purple hover:underline"
                      >
                        Fatura <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Aviso quando o gateway ainda aguarda credenciais no backend */}
      <Modal
        open={Boolean(gatewayNotice)}
        onClose={() => setGatewayNotice(null)}
        title="Checkout preparado — aguardando credenciais do gateway"
        description="Por segurança, nenhum plano pago é liberado sem confirmação real via webhook do gateway."
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4 text-xs sm:text-sm text-creora-text">
          <p className="leading-relaxed">{gatewayNotice}</p>
          <div className="rounded-xl border border-creora-border bg-creora-bg/70 p-3.5 space-y-1.5 text-xs">
            <p className="font-semibold">
              Para ativar pagamentos reais em produção (Mercado Pago, Asaas ou Stripe):
            </p>
            <p className="text-creora-muted">
              1. Faça o deploy das Edge Functions{' '}
              <code className="font-mono text-creora-text">create-checkout-session</code>{' '}
              e{' '}
              <code className="font-mono text-creora-text">payment-webhook</code>{' '}
              no Supabase.
            </p>
            <p className="text-creora-muted">
              2. Configure nos Secrets das Edge Functions as chaves privadas do gateway escolhido (nunca no frontend).
            </p>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setGatewayNotice(null)}>Entendi</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(downgradeTarget)}
        onClose={() => setDowngradeTarget(null)}
        onConfirm={() => void handleConfirmDowngrade()}
        isLoading={isDowngrading}
        confirmLabel="Confirmar downgrade"
        title="Confirmar mudança para plano inferior"
        description={
          downgradeTarget
            ? `Sua assinatura passará para o plano ${PLAN_NAME_BY_SLUG[downgradeTarget]} ao final do ciclo atual. Nenhum dado cadastrado será apagado.`
            : ''
        }
      />

      <ConfirmDialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
        isLoading={isCanceling}
        confirmLabel="Confirmar cancelamento"
        title="Cancelar assinatura"
        description={
          isTrialing
            ? 'Seu período de teste será encerrado e sua conta retornará ao plano Free imediatamente, preservando todos os seus dados.'
            : 'Sua assinatura não será renovada no próximo ciclo e voltará ao plano Free ao vencer, mantendo todos os seus dados salvos.'
        }
      />
    </div>
  )
}
