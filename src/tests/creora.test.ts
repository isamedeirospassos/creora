import { describe, expect, it } from 'vitest'
import {
  addDaysISO,
  addMonthsISO,
  formatTimeRange,
  getMonthGrid,
  getWeekDays,
} from '@/lib/calendar'
import { formatCurrency, formatDate } from '@/lib/formatters'
import { isValidMoney, moneyToInput, parseMoney } from '@/lib/money'
import {
  PLAN_CATALOG_DEFAULT,
  checkNumericLimit,
  getLimitsForSlug,
  getTrialDaysRemaining,
  hasPlanFeature,
  parsePlanBackendError,
  resolveEffectivePlanSlug,
} from '@/lib/planRules'
import { computeFinanceMetrics } from '@/services/financeService'
import { computeReportSummary } from '@/services/reportsService'
import type {
  Campaign,
  Deliverable,
  Expense,
  Payment,
  SubscriptionPlan,
  UserSubscription,
} from '@/types/database'

describe('CREORA — Formatação e utilitários monetários/datas', () => {
  it('converte e formata valores monetários corretamente', () => {
    expect(parseMoney('1.500,50')).toBe(1500.5)
    expect(parseMoney('2500.75')).toBe(2500.75)
    expect(parseMoney('')).toBe(0)
    expect(isValidMoney('abc')).toBe(false)
    expect(isValidMoney('890,00')).toBe(true)
    expect(moneyToInput(1234.5)).toBe('1234,5')
    expect(formatCurrency(1500.5).replace(/\u00A0/g, ' ')).toBe('R$ 1.500,50')
  })

  it('formata datas YYYY-MM-DD sem deslocamento de fuso UTC', () => {
    expect(formatDate('2026-12-02')).toBe('02/12/2026')
    expect(formatDate(null)).toBe('—')
  })

  it('calcula grade mensal, semanal e adição de meses corretamente', () => {
    expect(addDaysISO('2026-12-30', 3)).toBe('2027-01-02')
    expect(addMonthsISO('2026-01-31', 1)).toBe('2026-02-28')

    const week = getWeekDays('2026-12-02') // Quarta-feira
    expect(week).toHaveLength(7)
    expect(week[0].iso).toBe('2026-11-29')
    expect(week[6].iso).toBe('2026-12-05')

    const monthGrid = getMonthGrid('2026-12-02')
    expect(monthGrid.length % 7).toBe(0)
    expect(monthGrid.filter((c) => c.isCurrentMonth)).toHaveLength(31)

    expect(formatTimeRange('14:00:00', '15:30:00')).toBe('14:00 – 15:30')
    expect(formatTimeRange(null, null)).toBe('Dia inteiro')
  })
})

describe('CREORA — Regras financeiras e separação estrita de permutas', () => {
  const sampleCampaigns: Campaign[] = [
    {
      id: 'c1',
      user_id: 'u1',
      brand_id: 'b1',
      name: 'Campanha Paga',
      partnership_type: 'paid',
      start_date: '2026-12-01',
      due_date: '2026-12-20',
      agreed_amount: 2000,
      barter_value: 0,
      briefing: null,
      contract_id: null,
      notes: null,
      status: 'delivered',
      created_at: '2026-12-01T12:00:00Z',
      updated_at: '2026-12-01T12:00:00Z',
      brands: { id: 'b1', name: 'Marca Glow', logo_url: null },
    },
    {
      id: 'c2',
      user_id: 'u1',
      brand_id: 'b2',
      name: 'Campanha Permuta Pura',
      partnership_type: 'barter',
      start_date: '2026-12-02',
      due_date: '2026-12-15',
      agreed_amount: 0,
      barter_value: 900,
      briefing: null,
      contract_id: null,
      notes: null,
      status: 'approved',
      created_at: '2026-12-02T12:00:00Z',
      updated_at: '2026-12-02T12:00:00Z',
      brands: { id: 'b2', name: 'Marca Beauty', logo_url: null },
    },
  ]

  const samplePayments: Payment[] = [
    {
      id: 'p1',
      user_id: 'u1',
      brand_id: 'b1',
      campaign_id: 'c1',
      category: 'paid_campaign',
      description: 'Parcela 1/2',
      amount: 1000,
      amount_received: 1000,
      expected_date: '2026-12-05',
      received_date: '2026-12-05',
      payment_method: 'PIX',
      installment_number: 1,
      total_installments: 2,
      status: 'received',
      notes: null,
      created_at: '2026-12-01T12:00:00Z',
      updated_at: '2026-12-05T12:00:00Z',
      brands: { id: 'b1', name: 'Marca Glow' },
      campaigns: { id: 'c1', name: 'Campanha Paga', partnership_type: 'paid' },
    },
    {
      id: 'p2',
      user_id: 'u1',
      brand_id: 'b1',
      campaign_id: 'c1',
      category: 'paid_campaign',
      description: 'Parcela 2/2 (parcial)',
      amount: 1000,
      amount_received: 400,
      expected_date: '2026-12-20',
      received_date: '2026-12-10',
      payment_method: 'PIX',
      installment_number: 2,
      total_installments: 2,
      status: 'partially_received',
      notes: null,
      created_at: '2026-12-01T12:00:00Z',
      updated_at: '2026-12-10T12:00:00Z',
      brands: { id: 'b1', name: 'Marca Glow' },
      campaigns: { id: 'c1', name: 'Campanha Paga', partnership_type: 'paid' },
    },
  ]

  const sampleExpenses: Expense[] = [
    {
      id: 'e1',
      user_id: 'u1',
      category: 'equipment',
      description: 'Tripé',
      amount: 250,
      expense_date: '2026-12-03',
      payment_method: 'PIX',
      notes: null,
      created_at: '2026-12-03T12:00:00Z',
      updated_at: '2026-12-03T12:00:00Z',
    },
  ]

  it('isola permutas do dinheiro recebido e calcula resultado operacional exato', () => {
    const metrics = computeFinanceMetrics({
      payments: samplePayments,
      expenses: sampleExpenses,
      campaigns: sampleCampaigns,
      period: 'current_month',
      todayISO: '2026-12-12',
    })

    // Recebido: 1000 + 400 = 1400 (permuta de 900 NÃO entra)
    expect(metrics.totalReceived).toBe(1400)
    expect(metrics.monthlyRevenueReceived).toBe(1400)
    // A receber: 1000 - 400 = 600
    expect(metrics.totalReceivable).toBe(600)
    // Despesas: 250 -> Resultado: 1150
    expect(metrics.totalExpenses).toBe(250)
    expect(metrics.operatingResult).toBe(1150)
    // Permuta registrada separadamente
    expect(metrics.totalBarterEstimated).toBe(900)
  })

  it('consolida indicadores do módulo de Relatórios corretamente', () => {
    const deliverables: Deliverable[] = [
      {
        id: 'd1',
        user_id: 'u1',
        campaign_id: 'c1',
        title: '2x Vídeo TikTok',
        format: 'Vídeo TikTok',
        quantity: 2,
        recording_date: '2026-12-08',
        editing_date: '2026-12-10',
        submission_date: '2026-12-12',
        publish_date: '2026-12-18', // <= due_date 2026-12-20 (no prazo)
        status: 'published',
        content_url: null,
        brand_feedback: null,
        created_at: '2026-12-01T12:00:00Z',
        updated_at: '2026-12-18T12:00:00Z',
      },
      {
        id: 'd2',
        user_id: 'u1',
        campaign_id: 'c2',
        title: '1x Reels Instagram',
        format: 'Reels Instagram',
        quantity: 1,
        recording_date: '2026-12-10',
        editing_date: '2026-12-12',
        submission_date: '2026-12-14',
        publish_date: '2026-12-22', // > due_date 2026-12-15 (atrasado)
        status: 'approved',
        content_url: null,
        brand_feedback: null,
        created_at: '2026-12-02T12:00:00Z',
        updated_at: '2026-12-22T12:00:00Z',
      },
    ]

    const report = computeReportSummary({
      campaigns: sampleCampaigns,
      deliverables,
      payments: samplePayments,
      expenses: sampleExpenses,
      filters: {
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        brandId: 'all',
        partnershipType: 'all',
      },
    })

    expect(report.totalRevenueReceived).toBe(1400)
    expect(report.totalExpenses).toBe(250)
    expect(report.operatingResult).toBe(1150)
    expect(report.totalBarterEstimated).toBe(900)
    expect(report.completedCampaignsCount).toBe(2)
    expect(report.videosProducedCount).toBe(3)
    expect(report.deliveriesOnTimeCount).toBe(1)
    expect(report.deliveriesEvaluatedCount).toBe(2)
    expect(report.onTimeRatePercent).toBe(50)
    expect(report.averageTicketPerCampaign).toBe(1400)
  })
})

describe('CREORA — Planos, Trial de 7 dias, Limites e Permissões', () => {
  const samplePlans: SubscriptionPlan[] = (['free', 'creator', 'creator_pro'] as const).map(
    (slug, idx) => ({
      id: `plan-${idx}`,
      slug,
      name: PLAN_CATALOG_DEFAULT[slug].name,
      description: PLAN_CATALOG_DEFAULT[slug].description,
      monthly_price: PLAN_CATALOG_DEFAULT[slug].monthly_price,
      annual_price: PLAN_CATALOG_DEFAULT[slug].annual_price,
      features: PLAN_CATALOG_DEFAULT[slug].features,
      limits: PLAN_CATALOG_DEFAULT[slug].limits,
      sort_order: idx + 1,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    })
  )

  it('concede Creator Pro durante os 7 dias de teste e volta para Free após expiração', () => {
    const now = new Date('2026-12-01T12:00:00Z').getTime()
    const trialingSub: UserSubscription = {
      id: 'sub-1',
      user_id: 'u1',
      plan_id: 'plan-2',
      scheduled_plan_id: null,
      status: 'trialing',
      billing_cycle: 'monthly',
      started_at: '2026-12-01T12:00:00Z',
      current_period_start: '2026-12-01T12:00:00Z',
      current_period_end: '2026-12-08T12:00:00Z',
      canceled_at: null,
      cancel_at_period_end: false,
      trial_ends_at: '2026-12-08T12:00:00Z',
      payment_provider: null,
      provider_customer_id: null,
      provider_subscription_id: null,
      created_at: '2026-12-01T12:00:00Z',
      updated_at: '2026-12-01T12:00:00Z',
    }

    expect(resolveEffectivePlanSlug(trialingSub, samplePlans, now)).toBe('creator_pro')
    expect(getTrialDaysRemaining(trialingSub, now)).toBe(7)

    const afterExpiry = new Date('2026-12-09T00:00:00Z').getTime()
    expect(resolveEffectivePlanSlug(trialingSub, samplePlans, afterExpiry)).toBe('free')
    expect(getTrialDaysRemaining(trialingSub, afterExpiry)).toBe(0)
  })

  it('aplica corretamente limites numéricos de Free, Creator e Creator Pro', () => {
    const freeLimits = getLimitsForSlug('free', samplePlans)
    const creatorLimits = getLimitsForSlug('creator', samplePlans)
    const proLimits = getLimitsForSlug('creator_pro', samplePlans)

    // Free: 2 marcas e 3 campanhas ativas
    expect(checkNumericLimit('free', freeLimits, 'brands', 1).allowed).toBe(true)
    expect(checkNumericLimit('free', freeLimits, 'brands', 2).allowed).toBe(false)
    expect(checkNumericLimit('free', freeLimits, 'active_campaigns', 3).allowed).toBe(false)

    // Creator: marcas ilimitadas, até 15 campanhas ativas
    expect(checkNumericLimit('creator', creatorLimits, 'brands', 50).allowed).toBe(true)
    expect(checkNumericLimit('creator', creatorLimits, 'active_campaigns', 14).nearLimit).toBe(true)
    expect(checkNumericLimit('creator', creatorLimits, 'active_campaigns', 15).allowed).toBe(false)
    expect(checkNumericLimit('creator', creatorLimits, 'active_campaigns', 15).suggestedPlan).toBe(
      'creator_pro'
    )

    // Creator Pro: tudo ilimitado
    expect(checkNumericLimit('creator_pro', proLimits, 'active_campaigns', 200).allowed).toBe(true)
    expect(
      checkNumericLimit('creator_pro', proLimits, 'deliverables_per_campaign', 200).allowed
    ).toBe(true)
  })

  it('distingue recursos exclusivos por plano e interpreta erros dos triggers do PostgreSQL', () => {
    const freeLimits = getLimitsForSlug('free', samplePlans)
    const creatorLimits = getLimitsForSlug('creator', samplePlans)
    const proLimits = getLimitsForSlug('creator_pro', samplePlans)

    expect(hasPlanFeature(freeLimits, 'products')).toBe(false)
    expect(hasPlanFeature(creatorLimits, 'products')).toBe(true)
    expect(hasPlanFeature(creatorLimits, 'contracts')).toBe(false)
    expect(hasPlanFeature(creatorLimits, 'kanban')).toBe(false)
    expect(hasPlanFeature(proLimits, 'contracts')).toBe(true)
    expect(hasPlanFeature(proLimits, 'export_reports')).toBe(true)

    const limitErr = parsePlanBackendError(
      'CREORA_PLAN_LIMIT:campaigns:15:Seu plano atual permite no máximo 15 campanhas ativas.'
    )
    expect(limitErr).toMatchObject({
      kind: 'limit',
      code: 'campaigns',
      limit: 15,
      requiredPlan: 'creator_pro',
    })

    const featureErr = parsePlanBackendError(
      'CREORA_PLAN_FEATURE:contracts:creator_pro:Gestão de contratos é exclusiva do plano Creator Pro.'
    )
    expect(featureErr).toMatchObject({
      kind: 'feature',
      code: 'contracts',
      requiredPlan: 'creator_pro',
    })
  })
})
