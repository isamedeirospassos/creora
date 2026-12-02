import * as React from 'react'
import { UpgradePromptModal } from '@/components/subscription/UpgradePromptModal'
import { useAuth } from '@/contexts/AuthContext'
import {
  checkNumericLimit,
  getLimitsForSlug,
  getTrialDaysRemaining,
  hasPlanFeature,
  type LimitCheckResult,
  type LimitedResource,
  PLAN_CATALOG_DEFAULT,
  resolveEffectivePlanSlug,
} from '@/lib/planRules'
import {
  ensureAndFetchMySubscription,
  fetchMyUsageCounts,
  listSubscriptionPlans,
} from '@/services/subscriptionService'
import type {
  PlanFeatureKey,
  PlanLimits,
  PlanSlug,
  SubscriptionPlan,
  SubscriptionUsage,
  UserSubscription,
} from '@/types/database'

export interface UpgradeModalPayload {
  title: string
  description: string
  recommendedSlug?: PlanSlug
}

interface SubscriptionContextValue {
  plans: SubscriptionPlan[]
  subscription: UserSubscription | null
  effectiveSlug: PlanSlug
  effectivePlanName: string
  limits: PlanLimits
  usage: SubscriptionUsage
  trialDaysRemaining: number
  isLoading: boolean
  refreshSubscription: () => Promise<void>
  canUse: (feature: PlanFeatureKey) => boolean
  checkLimit: (
    resource: LimitedResource,
    overrideCount?: number
  ) => LimitCheckResult
  openUpgradeModal: (payload: UpgradeModalPayload) => void
}

const SubscriptionContext = React.createContext<
  SubscriptionContextValue | undefined
>(undefined)

export function SubscriptionProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const { user } = useAuth()
  const [plans, setPlans] = React.useState<SubscriptionPlan[]>([])
  const [subscription, setSubscription] =
    React.useState<UserSubscription | null>(null)
  const [usage, setUsage] = React.useState<SubscriptionUsage>({
    brandsCount: 0,
    activeCampaignsCount: 0,
  })
  const [isLoading, setIsLoading] = React.useState(true)
  const [upgradePrompt, setUpgradePrompt] =
    React.useState<UpgradeModalPayload | null>(null)

  const refreshSubscription = React.useCallback(async () => {
    setIsLoading(true)
    try {
      const loadedPlans = await listSubscriptionPlans().catch(() => [])
      setPlans(loadedPlans)

      if (!user) {
        setSubscription(null)
        setUsage({ brandsCount: 0, activeCampaignsCount: 0 })
        return
      }

      const [sub, usageCounts] = await Promise.all([
        ensureAndFetchMySubscription().catch(() => null),
        fetchMyUsageCounts(user.id).catch(() => ({
          brandsCount: 0,
          activeCampaignsCount: 0,
        })),
      ])
      setSubscription(sub)
      setUsage(usageCounts)
    } finally {
      setIsLoading(false)
    }
  }, [user])

  React.useEffect(() => {
    void refreshSubscription()
  }, [refreshSubscription])

  const effectiveSlug = React.useMemo(
    () => resolveEffectivePlanSlug(subscription, plans),
    [subscription, plans]
  )

  const limits = React.useMemo(
    () => getLimitsForSlug(effectiveSlug, plans),
    [effectiveSlug, plans]
  )

  const trialDaysRemaining = React.useMemo(
    () => getTrialDaysRemaining(subscription),
    [subscription]
  )

  const effectivePlanName =
    plans.find((p) => p.slug === effectiveSlug)?.name ??
    PLAN_CATALOG_DEFAULT[effectiveSlug].name

  const canUse = React.useCallback(
    (feature: PlanFeatureKey) => hasPlanFeature(limits, feature),
    [limits]
  )

  const checkLimit = React.useCallback(
    (resource: LimitedResource, overrideCount?: number) => {
      const currentCount =
        overrideCount !== undefined
          ? overrideCount
          : resource === 'brands'
            ? usage.brandsCount
            : resource === 'active_campaigns'
              ? usage.activeCampaignsCount
              : 0

      return checkNumericLimit(effectiveSlug, limits, resource, currentCount)
    },
    [effectiveSlug, limits, usage]
  )

  const openUpgradeModal = React.useCallback((payload: UpgradeModalPayload) => {
    setUpgradePrompt(payload)
  }, [])

  return (
    <SubscriptionContext.Provider
      value={{
        plans,
        subscription,
        effectiveSlug,
        effectivePlanName,
        limits,
        usage,
        trialDaysRemaining,
        isLoading,
        refreshSubscription,
        canUse,
        checkLimit,
        openUpgradeModal,
      }}
    >
      {children}
      <UpgradePromptModal
        payload={upgradePrompt}
        currentSlug={effectiveSlug}
        plans={plans}
        onClose={() => setUpgradePrompt(null)}
      />
    </SubscriptionContext.Provider>
  )
}

export function useSubscription() {
  const ctx = React.useContext(SubscriptionContext)
  if (!ctx) {
    throw new Error(
      'useSubscription deve ser usado dentro de SubscriptionProvider.'
    )
  }
  return ctx
}
