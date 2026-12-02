import type {
  PlanFeatureKey,
  PlanLimits,
  PlanSlug,
  SubscriptionPlan,
  UserSubscription,
} from '@/types/database'

export const PLAN_CATALOG_DEFAULT: Record<
  PlanSlug,
  {
    name: string
    description: string
    monthly_price: number
    annual_price: number
    features: string[]
    limits: PlanLimits
  }
> = {
  free: {
    name: 'Free',
    description: 'Para quem está começando.',
    monthly_price: 0,
    annual_price: 0,
    features: [
      'Até 2 marcas cadastradas',
      'Até 3 campanhas ativas',
      'Controle básico de entregáveis',
      'Agenda básica',
      'Controle financeiro básico',
      'Dashboard com indicadores básicos',
    ],
    limits: {
      max_brands: 2,
      max_active_campaigns: 3,
      max_deliverables_per_campaign: 5,
      agenda_full: false,
      finance_full: false,
      barter_management: false,
      products: false,
      ideas_scripts: false,
      dashboard_full: false,
      reports_basic: false,
      kanban: false,
      reports_advanced: false,
      contracts: false,
      image_rights: false,
      export_reports: false,
      advanced_notifications: false,
      advanced_analytics: false,
    },
  },
  creator: {
    name: 'Creator',
    description: 'Para criadoras que querem organizar e profissionalizar sua rotina.',
    monthly_price: 19.9,
    annual_price: 199.0,
    features: [
      'Marcas ilimitadas',
      'Até 15 campanhas ativas',
      'Agenda completa',
      'Controle financeiro completo',
      'Controle de pagamentos recebidos e pendentes',
      'Gestão de permutas',
      'Cadastro de produtos recebidos',
      'Banco de ideias e roteiros',
      'Controle de entregáveis',
      'Dashboard completo',
      'Relatórios básicos',
    ],
    limits: {
      max_brands: null,
      max_active_campaigns: 15,
      max_deliverables_per_campaign: 20,
      agenda_full: true,
      finance_full: true,
      barter_management: true,
      products: true,
      ideas_scripts: true,
      dashboard_full: true,
      reports_basic: true,
      kanban: false,
      reports_advanced: false,
      contracts: false,
      image_rights: false,
      export_reports: false,
      advanced_notifications: false,
      advanced_analytics: false,
    },
  },
  creator_pro: {
    name: 'Creator Pro',
    description: 'Para criadoras que desejam uma gestão mais avançada do negócio.',
    monthly_price: 34.9,
    annual_price: 349.0,
    features: [
      'Tudo do plano Creator',
      'Campanhas ilimitadas',
      'Entregáveis ilimitados',
      'Kanban completo',
      'Relatórios avançados',
      'Gestão de contratos',
      'Controle de direitos de uso de imagem',
      'Exportação de dados e relatórios (PDF e Excel)',
      'Notificações e lembretes avançados',
      'Indicadores avançados de desempenho e faturamento',
    ],
    limits: {
      max_brands: null,
      max_active_campaigns: null,
      max_deliverables_per_campaign: null,
      agenda_full: true,
      finance_full: true,
      barter_management: true,
      products: true,
      ideas_scripts: true,
      dashboard_full: true,
      reports_basic: true,
      kanban: true,
      reports_advanced: true,
      contracts: true,
      image_rights: true,
      export_reports: true,
      advanced_notifications: true,
      advanced_analytics: true,
    },
  },
}

/**
 * Resolve o slug do plano efetivamente ativo considerando período de teste e vencimento.
 */
export function resolveEffectivePlanSlug(
  subscription: UserSubscription | null,
  plans: SubscriptionPlan[],
  nowMs = Date.now()
): PlanSlug {
  if (!subscription) return 'free'

  if (subscription.status === 'trialing') {
    if (!subscription.trial_ends_at) return 'creator_pro'
    const trialEndMs = new Date(subscription.trial_ends_at).getTime()
    return trialEndMs > nowMs ? 'creator_pro' : 'free'
  }

  const planFromSub =
    subscription.plan ?? plans.find((p) => p.id === subscription.plan_id)

  if (subscription.status === 'active') {
    if (!subscription.current_period_end) {
      return planFromSub?.slug ?? 'free'
    }
    const endMs = new Date(subscription.current_period_end).getTime()
    return endMs > nowMs ? (planFromSub?.slug ?? 'free') : 'free'
  }

  // Assinatura cancelada mantém acesso até o fim do período já pago
  if (subscription.status === 'canceled' && subscription.current_period_end) {
    const endMs = new Date(subscription.current_period_end).getTime()
    if (endMs > nowMs) {
      return planFromSub?.slug ?? 'free'
    }
  }

  return 'free'
}

export function getTrialDaysRemaining(
  subscription: UserSubscription | null,
  nowMs = Date.now()
): number {
  if (!subscription || subscription.status !== 'trialing' || !subscription.trial_ends_at) {
    return 0
  }
  const diffMs = new Date(subscription.trial_ends_at).getTime() - nowMs
  if (diffMs <= 0) return 0
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
}

export function getLimitsForSlug(
  slug: PlanSlug,
  plans: SubscriptionPlan[]
): PlanLimits {
  const fromDb = plans.find((p) => p.slug === slug)?.limits
  return {
    ...PLAN_CATALOG_DEFAULT[slug].limits,
    ...(fromDb ?? {}),
  }
}

export function hasPlanFeature(
  limits: PlanLimits,
  feature: PlanFeatureKey
): boolean {
  return Boolean(limits[feature])
}

export type LimitedResource = 'brands' | 'active_campaigns' | 'deliverables_per_campaign'

export interface LimitCheckResult {
  allowed: boolean
  current: number
  limit: number | null
  remaining: number | null
  nearLimit: boolean
  suggestedPlan: PlanSlug | null
}

export function checkNumericLimit(
  slug: PlanSlug,
  limits: PlanLimits,
  resource: LimitedResource,
  currentCount: number
): LimitCheckResult {
  const limitMap: Record<LimitedResource, number | null> = {
    brands: limits.max_brands,
    active_campaigns: limits.max_active_campaigns,
    deliverables_per_campaign: limits.max_deliverables_per_campaign,
  }

  const limit = limitMap[resource]
  if (limit === null || limit === undefined) {
    return {
      allowed: true,
      current: currentCount,
      limit: null,
      remaining: null,
      nearLimit: false,
      suggestedPlan: null,
    }
  }

  const allowed = currentCount < limit
  const remaining = Math.max(0, limit - currentCount)
  const nearLimit = currentCount >= Math.max(1, Math.floor(limit * 0.8))
  const suggestedPlan: PlanSlug = slug === 'free' ? 'creator' : 'creator_pro'

  return {
    allowed,
    current: currentCount,
    limit,
    remaining,
    nearLimit,
    suggestedPlan,
  }
}

export interface ParsedPlanError {
  kind: 'limit' | 'feature'
  code: string
  limit?: number
  requiredPlan?: PlanSlug
  message: string
}

export function parsePlanBackendError(errorMessage: string): ParsedPlanError | null {
  if (errorMessage.includes('CREORA_PLAN_LIMIT:')) {
    const idx = errorMessage.indexOf('CREORA_PLAN_LIMIT:')
    const payload = errorMessage.slice(idx).split(':')
    const code = payload[1] ?? ''
    const limit = Number(payload[2] ?? '0')
    const message = payload.slice(3).join(':') || 'Limite do plano atual atingido.'
    return {
      kind: 'limit',
      code,
      limit,
      requiredPlan: code === 'campaigns' && limit >= 15 ? 'creator_pro' : 'creator',
      message,
    }
  }

  if (errorMessage.includes('CREORA_PLAN_FEATURE:')) {
    const idx = errorMessage.indexOf('CREORA_PLAN_FEATURE:')
    const payload = errorMessage.slice(idx).split(':')
    const code = payload[1] ?? ''
    const requiredPlan = (payload[2] as PlanSlug | undefined) ?? 'creator_pro'
    const message =
      payload.slice(3).join(':') ||
      'Este recurso faz parte de um plano superior.'
    return {
      kind: 'feature',
      code,
      requiredPlan,
      message,
    }
  }

  return null
}

export const PLAN_NAME_BY_SLUG: Record<PlanSlug, string> = {
  free: 'Free',
  creator: 'Creator',
  creator_pro: 'Creator Pro',
}
