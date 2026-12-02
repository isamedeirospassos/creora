import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function verifyStripeSignature(
  rawBody: string,
  sigHeader: string,
  webhookSecret: string
): Promise<boolean> {
  const parts = Object.fromEntries(
    sigHeader.split(',').map((item) => {
      const [k, v] = item.split('=')
      return [k?.trim(), v?.trim()]
    })
  )

  const timestamp = parts.t
  const v1 = parts.v1
  if (!timestamp || !v1) return false

  // Tolerância de 5 minutos contra replay
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp))
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`)
  )
  const expectedHex = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  return timingSafeEqual(expectedHex, v1)
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: 'Configuração Supabase ausente.' }, 500)
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey)
  const rawBody = await req.text()

  // ====================================================================
  // 1) WEBHOOK STRIPE
  // ====================================================================
  const stripeSignature = req.headers.get('stripe-signature')
  if (stripeSignature) {
    const stripeWebhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
    if (!stripeWebhookSecret) {
      return jsonResponse({ error: 'STRIPE_WEBHOOK_SECRET não configurado.' }, 500)
    }

    const valid = await verifyStripeSignature(
      rawBody,
      stripeSignature,
      stripeWebhookSecret
    )
    if (!valid) {
      return jsonResponse({ error: 'Assinatura Stripe inválida.' }, 400)
    }

    const event = JSON.parse(rawBody) as {
      type: string
      data: { object: Record<string, unknown> }
    }
    const obj = event.data?.object ?? {}
    const metadata = (obj.metadata as Record<string, string> | undefined) ?? {}

    const userId =
      metadata.user_id ||
      (typeof obj.client_reference_id === 'string' ? obj.client_reference_id : undefined)
    const providerSubId =
      typeof obj.subscription === 'string'
        ? obj.subscription
        : typeof obj.id === 'string'
        ? obj.id
        : undefined

    // Resolver plano
    const resolvePlanId = async (slug?: string) => {
      if (!slug) return null
      const { data } = await admin
        .from('subscription_plans')
        .select('id')
        .eq('slug', slug)
        .maybeSingle()
      return data?.id ?? null
    }

    if (event.type === 'checkout.session.completed' && userId) {
      const planId = await resolvePlanId(metadata.plan_slug)
      if (planId) {
        const billingCycle = metadata.billing_cycle === 'annual' ? 'annual' : 'monthly'
        const now = new Date()
        const periodEnd = new Date(now)
        if (billingCycle === 'annual') periodEnd.setFullYear(periodEnd.getFullYear() + 1)
        else periodEnd.setMonth(periodEnd.getMonth() + 1)

        await admin.from('user_subscriptions').upsert(
          {
            user_id: userId,
            plan_id: planId,
            status: 'active',
            billing_cycle: billingCycle,
            started_at: now.toISOString(),
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            canceled_at: null,
            cancel_at_period_end: false,
            scheduled_plan_id: null,
            payment_provider: 'stripe',
            provider_customer_id:
              typeof obj.customer === 'string' ? obj.customer : null,
            provider_subscription_id: providerSubId ?? null,
          },
          { onConflict: 'user_id' }
        )
      }
    }

    if (event.type === 'invoice.paid') {
      const paymentId = typeof obj.id === 'string' ? obj.id : undefined
      const amount = Number(obj.amount_paid ?? 0) / 100
      const subId = typeof obj.subscription === 'string' ? obj.subscription : undefined

      if (subId) {
        const { data: subRow } = await admin
          .from('user_subscriptions')
          .select('id, user_id, plan_id, billing_cycle')
          .eq('provider_subscription_id', subId)
          .maybeSingle()

        if (subRow) {
          const linePeriod = (
            (obj.lines as { data?: Array<{ period?: { start?: number; end?: number } }> })
              ?.data?.[0]?.period
          )
          const periodStart = linePeriod?.start
            ? new Date(linePeriod.start * 1000).toISOString()
            : new Date().toISOString()
          const periodEnd = linePeriod?.end
            ? new Date(linePeriod.end * 1000).toISOString()
            : null

          await admin
            .from('user_subscriptions')
            .update({
              status: 'active',
              current_period_start: periodStart,
              ...(periodEnd ? { current_period_end: periodEnd } : {}),
            })
            .eq('id', subRow.id)

          if (paymentId) {
            await admin.from('subscription_payments').upsert(
              {
                user_id: subRow.user_id,
                subscription_id: subRow.id,
                plan_id: subRow.plan_id,
                amount,
                status: 'paid',
                payment_method: 'card',
                payment_provider: 'stripe',
                provider_payment_id: paymentId,
                paid_at: new Date().toISOString(),
              },
              { onConflict: 'provider_payment_id' }
            )
          }
        }
      }
    }

    if (event.type === 'invoice.payment_failed') {
      const paymentId = typeof obj.id === 'string' ? obj.id : undefined
      const amount = Number(obj.amount_due ?? 0) / 100
      const subId = typeof obj.subscription === 'string' ? obj.subscription : undefined

      if (subId) {
        const { data: subRow } = await admin
          .from('user_subscriptions')
          .select('id, user_id, plan_id')
          .eq('provider_subscription_id', subId)
          .maybeSingle()

        if (subRow) {
          await admin
            .from('user_subscriptions')
            .update({ status: 'past_due' })
            .eq('id', subRow.id)

          if (paymentId) {
            await admin.from('subscription_payments').upsert(
              {
                user_id: subRow.user_id,
                subscription_id: subRow.id,
                plan_id: subRow.plan_id,
                amount,
                status: 'failed',
                payment_method: 'card',
                payment_provider: 'stripe',
                provider_payment_id: paymentId,
              },
              { onConflict: 'provider_payment_id' }
            )
          }
        }
      }
    }

    if (event.type === 'customer.subscription.deleted' && providerSubId) {
      const { data: freePlan } = await admin
        .from('subscription_plans')
        .select('id')
        .eq('slug', 'free')
        .single()

      if (freePlan) {
        await admin
          .from('user_subscriptions')
          .update({
            plan_id: freePlan.id,
            status: 'expired',
            canceled_at: new Date().toISOString(),
            cancel_at_period_end: false,
            scheduled_plan_id: null,
          })
          .eq('provider_subscription_id', providerSubId)
      }
    }

    return jsonResponse({ received: true, provider: 'stripe' })
  }

  // ====================================================================
  // 2) WEBHOOK ASAAS (Cartão e Pix recorrente)
  // ====================================================================
  const asaasToken = req.headers.get('asaas-access-token')
  const expectedAsaasToken = Deno.env.get('ASAAS_WEBHOOK_TOKEN')

  if (expectedAsaasToken) {
    if (!asaasToken || !timingSafeEqual(asaasToken, expectedAsaasToken)) {
      return jsonResponse({ error: 'Token Asaas inválido.' }, 401)
    }
  } else {
    return jsonResponse({ error: 'ASAAS_WEBHOOK_TOKEN não configurado.' }, 500)
  }

  const payload = JSON.parse(rawBody) as {
    event: string
    payment?: {
      id?: string
      subscription?: string
      value?: number
      billingType?: string
      externalReference?: string
      confirmedDate?: string
    }
    subscription?: {
      id?: string
      externalReference?: string
    }
  }

  const evt = payload.event
  const payment = payload.payment

  let ref: { user_id?: string; plan_slug?: string; billing_cycle?: string } = {}
  const rawRef = payment?.externalReference || payload.subscription?.externalReference
  if (rawRef) {
    try {
      ref = JSON.parse(rawRef)
    } catch {
      ref = {}
    }
  }

  if ((evt === 'PAYMENT_CONFIRMED' || evt === 'PAYMENT_RECEIVED') && ref.user_id && ref.plan_slug) {
    const { data: planRow } = await admin
      .from('subscription_plans')
      .select('id')
      .eq('slug', ref.plan_slug)
      .maybeSingle()

    if (planRow) {
      const billingCycle = ref.billing_cycle === 'annual' ? 'annual' : 'monthly'
      const now = new Date()
      const periodEnd = new Date(now)
      if (billingCycle === 'annual') periodEnd.setFullYear(periodEnd.getFullYear() + 1)
      else periodEnd.setMonth(periodEnd.getMonth() + 1)

      const { data: subRow } = await admin
        .from('user_subscriptions')
        .upsert(
          {
            user_id: ref.user_id,
            plan_id: planRow.id,
            status: 'active',
            billing_cycle: billingCycle,
            started_at: now.toISOString(),
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            canceled_at: null,
            cancel_at_period_end: false,
            scheduled_plan_id: null,
            payment_provider: 'asaas',
            provider_subscription_id: payment?.subscription ?? null,
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .single()

      if (payment?.id && subRow) {
        const method = payment.billingType === 'PIX' ? 'pix' : 'card'
        await admin.from('subscription_payments').upsert(
          {
            user_id: ref.user_id,
            subscription_id: subRow.id,
            plan_id: planRow.id,
            amount: Number(payment.value ?? 0),
            status: 'paid',
            payment_method: method,
            payment_provider: 'asaas',
            provider_payment_id: payment.id,
            paid_at: payment.confirmedDate
              ? new Date(payment.confirmedDate).toISOString()
              : now.toISOString(),
          },
          { onConflict: 'provider_payment_id' }
        )
      }
    }
  }

  if (evt === 'PAYMENT_OVERDUE' && payment?.subscription) {
    await admin
      .from('user_subscriptions')
      .update({ status: 'past_due' })
      .eq('provider_subscription_id', payment.subscription)
  }

  if ((evt === 'SUBSCRIPTION_DELETED' || evt === 'SUBSCRIPTION_INACTIVATED') && payload.subscription?.id) {
    const { data: freePlan } = await admin
      .from('subscription_plans')
      .select('id')
      .eq('slug', 'free')
      .single()

    if (freePlan) {
      await admin
        .from('user_subscriptions')
        .update({
          plan_id: freePlan.id,
          status: 'canceled',
          canceled_at: new Date().toISOString(),
          cancel_at_period_end: false,
        })
        .eq('provider_subscription_id', payload.subscription.id)
    }
  }

  return jsonResponse({ received: true, provider: 'asaas' })
})
