import { getSaoPauloTodayISO } from '@/lib/formatters'
import { PLAN_CATALOG_DEFAULT } from '@/lib/planRules'
import { getSupabase } from '@/lib/supabase'
import type {
  BillingCycle,
  PlanSlug,
  SubscriptionPayment,
  SubscriptionPlan,
  SubscriptionUsage,
  UserSubscription,
} from '@/types/database'

function normalizePlan(row: Record<string, unknown>): SubscriptionPlan {
  const slug = row.slug as PlanSlug
  const fallback = PLAN_CATALOG_DEFAULT[slug] ?? PLAN_CATALOG_DEFAULT.free
  return {
    id: String(row.id),
    name: String(row.name ?? fallback.name),
    slug,
    description: String(row.description ?? fallback.description),
    monthly_price: Number(row.monthly_price ?? fallback.monthly_price),
    annual_price:
      row.annual_price !== null && row.annual_price !== undefined
        ? Number(row.annual_price)
        : fallback.annual_price,
    features: Array.isArray(row.features)
      ? (row.features as string[])
      : fallback.features,
    limits: {
      ...fallback.limits,
      ...((row.limits as Record<string, unknown>) ?? {}),
    },
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active ?? true),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export async function listSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })

  if (error) {
    throw new Error(`Erro ao carregar planos: ${error.message}`)
  }

  return (data ?? []).map((row) => normalizePlan(row as Record<string, unknown>))
}

export async function ensureAndFetchMySubscription(): Promise<UserSubscription | null> {
  const supabase = getSupabase()

  // Garante trial de 7 dias e reconcilia eventual expiração/downgrade no backend
  const { error: rpcError } = await supabase.rpc('ensure_my_subscription')
  if (rpcError) {
    // Se a migration 00006 ainda não foi rodada no Supabase, evita quebrar o app existente
    if (
      rpcError.message.toLowerCase().includes('could not find the function') ||
      rpcError.code === '42883' ||
      rpcError.code === 'PGRST202'
    ) {
      return null
    }
    throw new Error(`Erro ao consultar assinatura: ${rpcError.message}`)
  }

  const { data, error } = await supabase
    .from('user_subscriptions')
    .select(
      '*, plan:subscription_plans!user_subscriptions_plan_id_fkey(*), scheduled_plan:subscription_plans!user_subscriptions_scheduled_plan_id_fkey(*)'
    )
    .maybeSingle()

  if (error) {
    throw new Error(`Erro ao carregar detalhes da assinatura: ${error.message}`)
  }
  if (!data) return null

  return {
    ...(data as UserSubscription),
    plan: data.plan ? normalizePlan(data.plan as Record<string, unknown>) : null,
    scheduled_plan: data.scheduled_plan
      ? normalizePlan(data.scheduled_plan as Record<string, unknown>)
      : null,
  }
}

export async function fetchMyUsageCounts(
  userId: string
): Promise<SubscriptionUsage> {
  const supabase = getSupabase()
  const [brandsRes, campaignsRes] = await Promise.all([
    supabase
      .from('brands')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    supabase
      .from('campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .not('status', 'in', '(delivered,cancelled)'),
  ])

  return {
    brandsCount: brandsRes.count ?? 0,
    activeCampaignsCount: campaignsRes.count ?? 0,
  }
}

export async function listMySubscriptionPayments(): Promise<
  SubscriptionPayment[]
> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(
      `Erro ao carregar histórico de pagamentos da assinatura: ${error.message}`
    )
  }

  return (data ?? []) as SubscriptionPayment[]
}

export async function requestSubscriptionDowngrade(
  targetSlug: PlanSlug
): Promise<UserSubscription> {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc(
    'request_my_subscription_downgrade',
    { p_target_slug: targetSlug }
  )

  if (error) {
    throw new Error(`Erro ao solicitar alteração de plano: ${error.message}`)
  }

  return data as UserSubscription
}

export async function cancelMySubscription(): Promise<UserSubscription> {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('cancel_my_subscription')

  if (error) {
    throw new Error(`Erro ao cancelar assinatura: ${error.message}`)
  }

  return data as UserSubscription
}

export interface CheckoutSessionResult {
  checkoutUrl?: string
  requiresGatewaySetup?: boolean
  message: string
}

export type CheckoutMode = 'subscription' | 'pix'

/**
 * Chama a Edge Function segura de criação de checkout (Mercado Pago, Asaas ou Stripe).
 * Jamais libera plano pago apenas pelo clique no frontend.
 */
export async function startGatewayCheckout(params: {
  planSlug: Exclude<PlanSlug, 'free'>
  billingCycle: BillingCycle
  checkoutMode?: CheckoutMode
}): Promise<CheckoutSessionResult> {
  const supabase = getSupabase()
  const baseAppUrl = `${window.location.origin}${import.meta.env.BASE_URL}`

  const { data, error } = await supabase.functions.invoke(
    'create-checkout-session',
    {
      body: {
        planSlug: params.planSlug,
        billingCycle: params.billingCycle,
        checkoutMode: params.checkoutMode ?? 'subscription',
        successUrl: `${baseAppUrl}meu-plano?checkout=sucesso`,
        cancelUrl: `${baseAppUrl}meu-plano?checkout=cancelado`,
        pendingUrl: `${baseAppUrl}meu-plano?checkout=pendente`,
      },
    }
  )

  if (error) {
    let detailedMsg = error.message || ''
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try {
        const errJson = (await ctx.clone().json()) as { error?: string; message?: string }
        if (errJson?.error || errJson?.message) {
          detailedMsg = errJson.error || errJson.message || detailedMsg
        }
      } catch {
        // mantém mensagem padrão caso o corpo não seja JSON
      }
    }

    if (
      detailedMsg.includes('Failed to send a request to the Edge Function') ||
      detailedMsg.includes('404') ||
      detailedMsg.includes('503')
    ) {
      return {
        requiresGatewaySetup: true,
        message:
          'Gateway de pagamento preparado na arquitetura, aguardando implantação da Edge Function e credenciais privadas (Mercado Pago, Asaas ou Stripe) no Supabase.',
      }
    }
    throw new Error(`Erro ao iniciar checkout: ${detailedMsg}`)
  }

  const payload = data as {
    checkoutUrl?: string
    configured?: boolean
    message?: string
  } | null

  if (payload?.configured === false) {
    return {
      requiresGatewaySetup: true,
      message:
        payload.message ||
        'Gateway aguardando configuração das credenciais privadas no backend do Supabase.',
    }
  }

  if (!payload?.checkoutUrl) {
    return {
      requiresGatewaySetup: true,
      message:
        payload?.message ||
        'Não foi possível obter a URL de pagamento do gateway.',
    }
  }

  return {
    checkoutUrl: payload.checkoutUrl,
    requiresGatewaySetup: false,
    message: 'Redirecionando para o checkout seguro...',
  }
}

/**
 * Exportação portátil de todos os dados da criadora em JSON (sempre liberado mesmo após downgrade/cancelamento).
 */
export async function exportFullUserDataBackup(): Promise<void> {
  const supabase = getSupabase()
  const [
    profileRes,
    brandsRes,
    campaignsRes,
    deliverablesRes,
    eventsRes,
    tasksRes,
    paymentsRes,
    expensesRes,
    productsRes,
    ideasRes,
    scriptsRes,
    contractsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').maybeSingle(),
    supabase.from('brands').select('*'),
    supabase.from('campaigns').select('*'),
    supabase.from('deliverables').select('*'),
    supabase.from('calendar_events').select('*'),
    supabase.from('tasks').select('*'),
    supabase.from('payments').select('*'),
    supabase.from('expenses').select('*'),
    supabase.from('products').select('*'),
    supabase.from('ideas').select('*'),
    supabase.from('scripts').select('*'),
    supabase.from('contracts').select('*'),
  ])

  const backup = {
    exported_at: new Date().toISOString(),
    platform: 'creora.',
    profile: profileRes.data ?? null,
    brands: brandsRes.data ?? [],
    campaigns: campaignsRes.data ?? [],
    deliverables: deliverablesRes.data ?? [],
    calendar_events: eventsRes.data ?? [],
    tasks: tasksRes.data ?? [],
    payments: paymentsRes.data ?? [],
    expenses: expensesRes.data ?? [],
    products: productsRes.data ?? [],
    ideas: ideasRes.data ?? [],
    scripts: scriptsRes.data ?? [],
    contracts: contractsRes.data ?? [],
  }

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `creora-backup-dados-${getSaoPauloTodayISO()}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
