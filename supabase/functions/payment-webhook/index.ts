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

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(message)
  )
  return Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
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

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp))
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false

  const expectedHex = await hmacSha256Hex(
    webhookSecret,
    `${timestamp}.${rawBody}`
  )
  return timingSafeEqual(expectedHex, v1)
}

async function verifyMercadoPagoSignature(
  req: Request,
  dataId: string,
  webhookSecret: string
): Promise<boolean> {
  const xSignature = req.headers.get('x-signature')
  const xRequestId = req.headers.get('x-request-id') || ''
  if (!xSignature) return false

  const parts = Object.fromEntries(
    xSignature.split(',').map((item) => {
      const [k, v] = item.split('=')
      return [k?.trim(), v?.trim()]
    })
  )

  const ts = parts.ts
  const v1 = parts.v1
  if (!ts || !v1) return false

  const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`
  const expectedHex = await hmacSha256Hex(webhookSecret, manifest)
  return timingSafeEqual(expectedHex, v1)
}

function parseExternalReference(raw?: string | null): {
  user_id?: string
  plan_slug?: string
  billing_cycle?: string
  mode?: string
} {
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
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
  const url = new URL(req.url)
  const providerParam = url.searchParams.get('provider')?.toLowerCase()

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
          .select('id, user_id')
          .eq('provider_subscription_id', subId)
          .maybeSingle()

        if (subRow) {
          const linePeriod = (
            obj.lines as { data?: Array<{ period?: { start?: number; end?: number } }> }
          )?.data?.[0]?.period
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
          .select('id, user_id')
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
  if (asaasToken || providerParam === 'asaas') {
    const expectedAsaasToken = Deno.env.get('ASAAS_WEBHOOK_TOKEN')
    if (!expectedAsaasToken || !asaasToken || !timingSafeEqual(asaasToken, expectedAsaasToken)) {
      return jsonResponse({ error: 'Token Asaas inválido.' }, 401)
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
        invoiceUrl?: string
      }
      subscription?: {
        id?: string
        externalReference?: string
      }
    }

    const evt = payload.event
    const payment = payload.payment
    const ref = parseExternalReference(
      payment?.externalReference || payload.subscription?.externalReference
    )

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
              amount: Number(payment.value ?? 0),
              status: 'paid',
              payment_method: method,
              payment_provider: 'asaas',
              provider_payment_id: payment.id,
              invoice_url: payment.invoiceUrl ?? null,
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
  }

  // ====================================================================
  // 3) WEBHOOK MERCADO PAGO (Assinaturas /preapproval e pagamentos)
  // ====================================================================
  const mpAccessToken =
    Deno.env.get('MERCADOPAGO_ACCESS_TOKEN') || Deno.env.get('MP_ACCESS_TOKEN')
  if (!mpAccessToken) {
    return jsonResponse({ error: 'MERCADOPAGO_ACCESS_TOKEN não configurado.' }, 500)
  }

  const body = JSON.parse(rawBody || '{}') as {
    type?: string
    topic?: string
    action?: string
    data?: { id?: string | number }
    id?: string | number
  }

  const resourceId =
    (body.data?.id !== undefined ? String(body.data.id) : undefined) ||
    url.searchParams.get('data.id') ||
    url.searchParams.get('id') ||
    (body.id !== undefined ? String(body.id) : undefined)

  const topic = body.type || body.topic || url.searchParams.get('topic') || ''

  if (!resourceId) {
    return jsonResponse({ received: true, ignored: 'missing_resource_id' })
  }

  const mpWebhookSecret = Deno.env.get('MERCADOPAGO_WEBHOOK_SECRET')
  if (mpWebhookSecret) {
    const valid = await verifyMercadoPagoSignature(req, resourceId, mpWebhookSecret)
    if (!valid) {
      return jsonResponse({ error: 'Assinatura x-signature do Mercado Pago inválida.' }, 401)
    }
  }

  // Evento de status da assinatura (/preapproval)
  if (topic === 'subscription_preapproval' || topic === 'preapproval') {
    const mpRes = await fetch(`https://api.mercadopago.com/preapproval/${resourceId}`, {
      headers: { Authorization: `Bearer ${mpAccessToken}` },
    })
    if (!mpRes.ok) {
      return jsonResponse({ error: 'Falha ao consultar assinatura no Mercado Pago.' }, 502)
    }

    const preapproval = (await mpRes.json()) as {
      id: string
      status: string
      preapproval_plan_id?: string
      external_reference?: string
      payer_id?: number
      auto_recurring?: {
        frequency?: number
        transaction_amount?: number
      }
    }

    let ref = parseExternalReference(preapproval.external_reference)
    if ((!ref.user_id || !ref.plan_slug) && preapproval.preapproval_plan_id) {
      const planInfoRes = await fetch(
        `https://api.mercadopago.com/preapproval_plan/${preapproval.preapproval_plan_id}`,
        { headers: { Authorization: `Bearer ${mpAccessToken}` } }
      )
      if (planInfoRes.ok) {
        const planInfo = (await planInfoRes.json()) as {
          external_reference?: string
        }
        ref = parseExternalReference(planInfo.external_reference)
      }
    }
    if (!ref.user_id || !ref.plan_slug) {
      return jsonResponse({ received: true, ignored: 'missing_external_reference' })
    }

    const { data: planRow } = await admin
      .from('subscription_plans')
      .select('id')
      .eq('slug', ref.plan_slug)
      .maybeSingle()

    if (!planRow) {
      return jsonResponse({ received: true, ignored: 'unknown_plan' })
    }

    const billingCycle = ref.billing_cycle === 'annual' ? 'annual' : 'monthly'
    const now = new Date()
    const periodEnd = new Date(now)
    if (billingCycle === 'annual') periodEnd.setFullYear(periodEnd.getFullYear() + 1)
    else periodEnd.setMonth(periodEnd.getMonth() + 1)

    if (preapproval.status === 'authorized') {
      await admin.from('user_subscriptions').upsert(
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
          payment_provider: 'mercadopago',
          provider_customer_id: preapproval.payer_id ? String(preapproval.payer_id) : null,
          provider_subscription_id: preapproval.id,
        },
        { onConflict: 'user_id' }
      )
    } else if (preapproval.status === 'paused') {
      await admin
        .from('user_subscriptions')
        .update({ status: 'past_due' })
        .eq('provider_subscription_id', preapproval.id)
    } else if (preapproval.status === 'cancelled') {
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
            canceled_at: now.toISOString(),
            cancel_at_period_end: false,
            scheduled_plan_id: null,
          })
          .eq('provider_subscription_id', preapproval.id)
      }
    }

    return jsonResponse({ received: true, provider: 'mercadopago', topic })
  }

  // Evento de cobrança recorrente autorizada ou pagamento individual
  if (topic === 'subscription_authorized_payment' || topic === 'payment') {
    const endpoint =
      topic === 'subscription_authorized_payment'
        ? `https://api.mercadopago.com/authorized_payments/${resourceId}`
        : `https://api.mercadopago.com/v1/payments/${resourceId}`

    const payRes = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${mpAccessToken}` },
    })
    if (!payRes.ok) {
      return jsonResponse({ error: 'Falha ao consultar pagamento no Mercado Pago.' }, 502)
    }

    const payData = (await payRes.json()) as {
      id?: string | number
      preapproval_id?: string
      status?: string
      transaction_amount?: number
      payment_method_id?: string
      date_approved?: string
      external_reference?: string
      payment?: { id?: string | number; status?: string }
    }

    const effectiveStatus = payData.payment?.status || payData.status || 'pending'
    const paymentProviderId = String(payData.payment?.id ?? payData.id ?? resourceId)
    const preapprovalId = payData.preapproval_id
    const ref = parseExternalReference(payData.external_reference)

    let subRow: { id: string; user_id: string; billing_cycle: string } | null = null
    if (preapprovalId) {
      const { data } = await admin
        .from('user_subscriptions')
        .select('id, user_id, billing_cycle')
        .eq('provider_subscription_id', preapprovalId)
        .maybeSingle()
      subRow = data
    } else if (ref.user_id) {
      const { data } = await admin
        .from('user_subscriptions')
        .select('id, user_id, billing_cycle')
        .eq('user_id', ref.user_id)
        .maybeSingle()
      subRow = data
    }

    if (subRow) {
      const mappedStatus =
        effectiveStatus === 'approved' || effectiveStatus === 'processed'
          ? 'paid'
          : effectiveStatus === 'refunded' || effectiveStatus === 'charged_back'
            ? 'refunded'
            : effectiveStatus === 'rejected' || effectiveStatus === 'cancelled'
              ? 'failed'
              : 'pending'

      const payMethod =
        payData.payment_method_id === 'pix'
          ? 'pix'
          : payData.payment_method_id?.includes('bol')
            ? 'boleto'
            : 'card'

      await admin.from('subscription_payments').upsert(
        {
          user_id: subRow.user_id,
          subscription_id: subRow.id,
          amount: Number(payData.transaction_amount ?? 0),
          status: mappedStatus,
          payment_method: payMethod,
          payment_provider: 'mercadopago',
          provider_payment_id: paymentProviderId,
          paid_at:
            mappedStatus === 'paid'
              ? payData.date_approved || new Date().toISOString()
              : null,
        },
        { onConflict: 'provider_payment_id' }
      )

      if (mappedStatus === 'paid') {
        const now = new Date()
        const effectiveCycle =
          ref.billing_cycle === 'annual' || subRow.billing_cycle === 'annual'
            ? 'annual'
            : 'monthly'
        const periodEnd = new Date(now)
        if (effectiveCycle === 'annual') periodEnd.setFullYear(periodEnd.getFullYear() + 1)
        else periodEnd.setMonth(periodEnd.getMonth() + 1)

        let paidPlanId: string | undefined
        if (ref.plan_slug) {
          const { data: planRow } = await admin
            .from('subscription_plans')
            .select('id')
            .eq('slug', ref.plan_slug)
            .maybeSingle()
          paidPlanId = planRow?.id
        }

        await admin
          .from('user_subscriptions')
          .update({
            ...(paidPlanId ? { plan_id: paidPlanId } : {}),
            status: 'active',
            billing_cycle: effectiveCycle,
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            canceled_at: null,
            cancel_at_period_end: ref.mode === 'pix',
            scheduled_plan_id: null,
            payment_provider: 'mercadopago',
          })
          .eq('id', subRow.id)
      } else if (mappedStatus === 'failed') {
        await admin
          .from('user_subscriptions')
          .update({ status: 'past_due' })
          .eq('id', subRow.id)
      }
    }

    return jsonResponse({ received: true, provider: 'mercadopago', topic })
  }

  return jsonResponse({ received: true, provider: 'mercadopago', ignored: topic })
})
