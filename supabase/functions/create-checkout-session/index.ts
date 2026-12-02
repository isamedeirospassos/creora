import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type PaidPlanSlug = 'creator' | 'creator_pro'
type BillingCycle = 'monthly' | 'annual'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function getStripePriceId(planSlug: PaidPlanSlug, billingCycle: BillingCycle): string | undefined {
  const key = `STRIPE_PRICE_${planSlug.toUpperCase()}_${billingCycle.toUpperCase()}`
  return Deno.env.get(key)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return jsonResponse({
        configured: false,
        message: 'Variáveis internas do Supabase indisponíveis nesta Edge Function.',
      })
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Autenticação obrigatória.' }, 401)
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401)
    }

    const body = (await req.json().catch(() => ({}))) as {
      planSlug?: string
      billingCycle?: string
      checkoutMode?: string
      successUrl?: string
      cancelUrl?: string
      pendingUrl?: string
    }

    const planSlug = body.planSlug as PaidPlanSlug | undefined
    const billingCycle = (body.billingCycle === 'annual' ? 'annual' : 'monthly') as BillingCycle
    const checkoutMode = body.checkoutMode === 'pix' ? 'pix' : 'subscription'

    if (planSlug !== 'creator' && planSlug !== 'creator_pro') {
      return jsonResponse({ error: 'Plano selecionado inválido.' }, 400)
    }

    const admin = createClient(supabaseUrl, supabaseServiceKey)

    const { data: plan, error: planErr } = await admin
      .from('subscription_plans')
      .select('id, name, slug, monthly_price, annual_price')
      .eq('slug', planSlug)
      .eq('is_active', true)
      .single()

    if (planErr || !plan) {
      return jsonResponse({ error: 'Plano não encontrado ou inativo.' }, 404)
    }

    const provider = (Deno.env.get('PAYMENT_PROVIDER') ?? 'mercadopago').toLowerCase()
    const origin = req.headers.get('origin') || 'http://localhost:5173'
    const successUrl =
      typeof body.successUrl === 'string' && body.successUrl.startsWith('http')
        ? body.successUrl
        : `${origin}/meu-plano?checkout=sucesso`
    const cancelUrl =
      typeof body.cancelUrl === 'string' && body.cancelUrl.startsWith('http')
        ? body.cancelUrl
        : `${origin}/meu-plano?checkout=cancelado`
    const pendingUrl =
      typeof body.pendingUrl === 'string' && body.pendingUrl.startsWith('http')
        ? body.pendingUrl
        : `${origin}/meu-plano?checkout=pendente`

    // ------------------------------------------------------------------
    // 1) MERCADO PAGO (Assinatura recorrente OU Checkout Pro com Pix/Boleto)
    // ------------------------------------------------------------------
    if (provider === 'mercadopago') {
      const mpAccessToken =
        Deno.env.get('MERCADOPAGO_ACCESS_TOKEN') || Deno.env.get('MP_ACCESS_TOKEN')

      if (!mpAccessToken) {
        return jsonResponse({
          configured: false,
          message:
            'Credencial privada do Mercado Pago (MERCADOPAGO_ACCESS_TOKEN) ainda não configurada nos Secrets do Supabase.',
        })
      }

      const amount =
        billingCycle === 'annual' && plan.annual_price
          ? Number(plan.annual_price)
          : Number(plan.monthly_price)

      const reason = `CREORA — Plano ${plan.name} (${billingCycle === 'annual' ? 'Anual' : 'Mensal'})`

      // 1A) Checkout Pro para pagamento avulso por período (Pix, Boleto e Cartão à vista)
      if (checkoutMode === 'pix') {
        const pixExternalReference = JSON.stringify({
          user_id: user.id,
          plan_slug: planSlug,
          billing_cycle: billingCycle,
          mode: 'pix',
        })

        const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mpAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [
              {
                id: planSlug,
                title: reason,
                quantity: 1,
                currency_id: 'BRL',
                unit_price: amount,
              },
            ],
            external_reference: pixExternalReference,
            back_urls: {
              success: successUrl,
              failure: cancelUrl,
              pending: pendingUrl,
            },
            ...(successUrl.startsWith('https://') ? { auto_return: 'approved' } : {}),
            notification_url: `${supabaseUrl}/functions/v1/payment-webhook?provider=mercadopago`,
            statement_descriptor: 'CREORA',
          }),
        })

        const prefData = await prefRes.json()
        const prefCheckoutUrl: string | undefined =
          prefData?.init_point || prefData?.sandbox_init_point

        if (!prefRes.ok || !prefCheckoutUrl) {
          return jsonResponse(
            {
              error:
                prefData?.message ||
                'Erro ao gerar checkout com Pix no Mercado Pago.',
            },
            502
          )
        }

        return jsonResponse({
          configured: true,
          provider: 'mercadopago',
          checkoutUrl: prefCheckoutUrl,
        })
      }

      if (!user.email) {
        return jsonResponse(
          { error: 'E-mail da conta é necessário para iniciar assinatura no Mercado Pago.' },
          400
        )
      }

      const externalReference = JSON.stringify({
        user_id: user.id,
        plan_slug: planSlug,
        billing_cycle: billingCycle,
      })

      const autoRecurring = {
        frequency: billingCycle === 'annual' ? 12 : 1,
        frequency_type: 'months',
        transaction_amount: amount,
        currency_id: 'BRL',
      }

      const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason,
          external_reference: externalReference,
          payer_email: user.email,
          auto_recurring: autoRecurring,
          back_url: successUrl,
          notification_url: `${supabaseUrl}/functions/v1/payment-webhook?provider=mercadopago`,
        }),
      })

      let mpData = await mpRes.json()
      let checkoutUrl: string | undefined =
        mpData?.init_point || mpData?.sandbox_init_point

      // Se /preapproval rejeitar por conta de payer_email (ex.: mesma conta ou sandbox vs real),
      // cria checkout via /preapproval_plan para a cliente escolher/entrar com a conta compradora no checkout.
      if (!mpRes.ok || !checkoutUrl) {
        const planCheckoutRes = await fetch(
          'https://api.mercadopago.com/preapproval_plan',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${mpAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              reason,
              external_reference: externalReference,
              auto_recurring: autoRecurring,
              back_url: successUrl,
            }),
          }
        )

        const planCheckoutData = await planCheckoutRes.json()
        const planInitPoint: string | undefined =
          planCheckoutData?.init_point || planCheckoutData?.sandbox_init_point

        if (planCheckoutRes.ok && planInitPoint) {
          mpData = planCheckoutData
          checkoutUrl = planInitPoint
        } else {
          const mpErr =
            planCheckoutData?.message ||
            mpData?.message ||
            'Erro ao criar assinatura recorrente no Mercado Pago.'
          return jsonResponse(
            {
              error: `${mpErr} (status ${planCheckoutRes.status}/${mpRes.status})`,
            },
            502
          )
        }
      }

      return jsonResponse({
        configured: true,
        provider: 'mercadopago',
        checkoutUrl,
      })
    }

    // ------------------------------------------------------------------
    // 2) ASAAS (Cartão de crédito e Pix recorrente no Brasil)
    // ------------------------------------------------------------------
    if (provider === 'asaas') {
      const asaasApiKey = Deno.env.get('ASAAS_API_KEY')
      const asaasBaseUrl =
        Deno.env.get('ASAAS_BASE_URL') || 'https://api.asaas.com/v3'

      if (!asaasApiKey) {
        return jsonResponse({
          configured: false,
          message:
            'Credencial privada do Asaas (ASAAS_API_KEY) ainda não está configurada no Supabase.',
        })
      }

      if (!user.email) {
        return jsonResponse(
          { error: 'E-mail da conta é necessário para gerar cobrança no Asaas.' },
          400
        )
      }

      const searchRes = await fetch(
        `${asaasBaseUrl}/customers?email=${encodeURIComponent(user.email)}`,
        { headers: { access_token: asaasApiKey } }
      )
      const searchJson = await searchRes.json()
      let customerId: string | undefined = searchJson?.data?.[0]?.id

      if (!customerId) {
        const { data: profile } = await admin
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle()

        const createCustRes = await fetch(`${asaasBaseUrl}/customers`, {
          method: 'POST',
          headers: {
            access_token: asaasApiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: profile?.full_name || user.email.split('@')[0],
            email: user.email,
            externalReference: user.id,
          }),
        })
        const custJson = await createCustRes.json()
        customerId = custJson?.id
      }

      if (!customerId) {
        return jsonResponse(
          { error: 'Não foi possível identificar cliente no Asaas.' },
          502
        )
      }

      const amount =
        billingCycle === 'annual' && plan.annual_price
          ? Number(plan.annual_price)
          : Number(plan.monthly_price)

      const nextDueDate = new Date().toISOString().slice(0, 10)
      const externalRef = JSON.stringify({
        user_id: user.id,
        plan_slug: planSlug,
        billing_cycle: billingCycle,
      })

      const subRes = await fetch(`${asaasBaseUrl}/subscriptions`, {
        method: 'POST',
        headers: {
          access_token: asaasApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customer: customerId,
          billingType: 'UNDEFINED',
          value: amount,
          nextDueDate,
          cycle: billingCycle === 'annual' ? 'YEARLY' : 'MONTHLY',
          description: `Assinatura CREORA — Plano ${plan.name} (${billingCycle === 'annual' ? 'Anual' : 'Mensal'})`,
          externalReference: externalRef,
        }),
      })

      const subJson = await subRes.json()
      if (!subRes.ok || !subJson?.id) {
        return jsonResponse(
          {
            error:
              subJson?.errors?.[0]?.description ||
              'Erro ao criar assinatura no Asaas.',
          },
          502
        )
      }

      const payListRes = await fetch(
        `${asaasBaseUrl}/subscriptions/${subJson.id}/payments`,
        { headers: { access_token: asaasApiKey } }
      )
      const payListJson = await payListRes.json()
      const invoiceUrl: string | undefined = payListJson?.data?.[0]?.invoiceUrl

      if (!invoiceUrl) {
        return jsonResponse(
          { error: 'Assinatura criada, mas URL da fatura Asaas indisponível.' },
          502
        )
      }

      return jsonResponse({
        configured: true,
        provider: 'asaas',
        checkoutUrl: invoiceUrl,
      })
    }

    // ------------------------------------------------------------------
    // 3) STRIPE CHECKOUT (Cartão de crédito recorrente)
    // ------------------------------------------------------------------
    if (provider === 'stripe') {
      const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')
      const priceId = getStripePriceId(planSlug, billingCycle)

      if (!stripeSecretKey || !priceId) {
        return jsonResponse({
          configured: false,
          message:
            'Credenciais privadas do Stripe (STRIPE_SECRET_KEY e STRIPE_PRICE_*) ainda não estão configuradas no Supabase.',
        })
      }

      const form = new URLSearchParams()
      form.set('mode', 'subscription')
      form.set('success_url', successUrl)
      form.set('cancel_url', cancelUrl)
      form.set('line_items[0][price]', priceId)
      form.set('line_items[0][quantity]', '1')
      form.set('client_reference_id', user.id)
      if (user.email) {
        form.set('customer_email', user.email)
      }
      form.set('metadata[user_id]', user.id)
      form.set('metadata[plan_slug]', planSlug)
      form.set('metadata[billing_cycle]', billingCycle)
      form.set('subscription_data[metadata][user_id]', user.id)
      form.set('subscription_data[metadata][plan_slug]', planSlug)
      form.set('subscription_data[metadata][billing_cycle]', billingCycle)

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      })

      const stripeData = await stripeRes.json()
      if (!stripeRes.ok || !stripeData?.url) {
        return jsonResponse(
          {
            error:
              stripeData?.error?.message ||
              'Erro ao criar sessão de checkout no Stripe.',
          },
          502
        )
      }

      return jsonResponse({
        configured: true,
        provider: 'stripe',
        checkoutUrl: stripeData.url,
      })
    }

    return jsonResponse({
      configured: false,
      message: `Provedor "${provider}" não suportado. Configure PAYMENT_PROVIDER como "mercadopago", "asaas" ou "stripe".`,
    })
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Erro interno no checkout.' },
      500
    )
  }
})
