import { CREORA_TIMEZONE, getSaoPauloTodayISO } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import {
  type Campaign,
  type Deliverable,
  type Expense,
  PARTNERSHIP_LABELS,
  type PartnershipType,
  type Payment,
} from '@/types/database'

export interface ReportFilters {
  startDate: string
  endDate: string
  brandId: string // 'all' ou UUID
  partnershipType: 'all' | PartnershipType
}

export interface ReportSummary {
  totalRevenueReceived: number
  totalExpenses: number
  operatingResult: number
  totalBarterEstimated: number
  completedCampaignsCount: number
  videosProducedCount: number
  deliveriesOnTimeCount: number
  deliveriesEvaluatedCount: number
  onTimeRatePercent: number | null
  averageTicketPerCampaign: number
  revenueByMonth: Array<{ monthKey: string; monthLabel: string; total: number }>
  revenueByBrand: Array<{ name: string; total: number }>
  revenueByPartnership: Array<{ name: string; total: number }>
  filteredCampaigns: Campaign[]
  filteredPayments: Payment[]
  filteredExpenses: Expense[]
}

function inDateRange(
  dateStr: string | null | undefined,
  startDate: string,
  endDate: string
): boolean {
  if (!dateStr) return false
  const d = dateStr.slice(0, 10)
  if (startDate && d < startDate) return false
  if (endDate && d > endDate) return false
  return true
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return monthKey
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0))
  const label = new Intl.DateTimeFormat('pt-BR', {
    timeZone: CREORA_TIMEZONE,
    month: 'short',
    year: '2-digit',
  })
    .format(dt)
    .replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function computeReportSummary(params: {
  campaigns: Campaign[]
  deliverables: Deliverable[]
  payments: Payment[]
  expenses: Expense[]
  filters: ReportFilters
}): ReportSummary {
  const { filters } = params

  // 1. Campanhas filtradas
  const filteredCampaigns = params.campaigns.filter((c) => {
    if (filters.brandId !== 'all' && c.brand_id !== filters.brandId) return false
    if (
      filters.partnershipType !== 'all' &&
      c.partnership_type !== filters.partnershipType
    ) {
      return false
    }
    const refDate = c.due_date ?? c.start_date ?? c.created_at.slice(0, 10)
    return inDateRange(refDate, filters.startDate, filters.endDate)
  })

  const matchingCampaignIds = new Set(filteredCampaigns.map((c) => c.id))
  const campaignById = new Map(params.campaigns.map((c) => [c.id, c]))

  // 2. Pagamentos filtrados (receitas reais recebidas; permuta nunca entra)
  const filteredPayments = params.payments.filter((p) => {
    if (filters.brandId !== 'all' && p.brand_id !== filters.brandId) return false
    const linkedCamp = p.campaign_id ? campaignById.get(p.campaign_id) : undefined
    const pType: PartnershipType =
      linkedCamp?.partnership_type ??
      p.campaigns?.partnership_type ??
      (p.category === 'affiliate' ? 'affiliate' : 'paid')
    if (filters.partnershipType !== 'all' && pType !== filters.partnershipType) {
      return false
    }
    const refDate = p.received_date ?? p.expected_date
    return inDateRange(refDate, filters.startDate, filters.endDate)
  })

  // 3. Despesas filtradas (despesas são globais do negócio, filtradas por período)
  const filteredExpenses = params.expenses.filter((e) =>
    inDateRange(e.expense_date, filters.startDate, filters.endDate)
  )

  let totalRevenueReceived = 0
  const monthMap = new Map<string, number>()
  const brandMap = new Map<string, number>()
  const partnershipMap = new Map<string, number>()
  const paidCampaignsWithRevenue = new Set<string>()

  for (const p of filteredPayments) {
    const received =
      p.status === 'received'
        ? Number(p.amount_received || p.amount || 0)
        : Number(p.amount_received ?? 0)

    if (received <= 0) continue

    totalRevenueReceived += received
    const refDate = p.received_date ?? p.expected_date
    const monthKey = refDate.slice(0, 7)
    monthMap.set(monthKey, (monthMap.get(monthKey) ?? 0) + received)

    const brandName = p.brands?.name || 'Sem marca'
    brandMap.set(brandName, (brandMap.get(brandName) ?? 0) + received)

    const linkedCamp = p.campaign_id ? campaignById.get(p.campaign_id) : undefined
    const pType: PartnershipType =
      linkedCamp?.partnership_type ??
      p.campaigns?.partnership_type ??
      (p.category === 'affiliate' ? 'affiliate' : 'paid')
    const pLabel = PARTNERSHIP_LABELS[pType]
    partnershipMap.set(pLabel, (partnershipMap.get(pLabel) ?? 0) + received)

    if (p.campaign_id) paidCampaignsWithRevenue.add(p.campaign_id)
  }

  const totalExpenses = filteredExpenses.reduce(
    (sum, e) => sum + Number(e.amount ?? 0),
    0
  )

  let totalBarterEstimated = 0
  let completedCampaignsCount = 0

  for (const c of filteredCampaigns) {
    if (c.status === 'delivered' || c.status === 'approved') {
      completedCampaignsCount += 1
    }
    if (c.status !== 'cancelled' && Number(c.barter_value ?? 0) > 0) {
      totalBarterEstimated += Number(c.barter_value ?? 0)
    }
  }

  // 4. Vídeos produzidos e entregas dentro do prazo
  const relevantDeliverables = params.deliverables.filter((d) => {
    const camp = campaignById.get(d.campaign_id)
    if (!camp) return false
    if (filters.brandId !== 'all' && camp.brand_id !== filters.brandId) return false
    if (
      filters.partnershipType !== 'all' &&
      camp.partnership_type !== filters.partnershipType
    ) {
      return false
    }
    const refDate =
      d.publish_date ??
      d.submission_date ??
      d.recording_date ??
      camp.due_date ??
      d.created_at.slice(0, 10)
    return (
      matchingCampaignIds.has(d.campaign_id) ||
      inDateRange(refDate, filters.startDate, filters.endDate)
    )
  })

  let videosProducedCount = 0
  let deliveriesOnTimeCount = 0
  let deliveriesEvaluatedCount = 0

  for (const d of relevantDeliverables) {
    const isProduced = ['sent_for_approval', 'approved', 'published'].includes(
      d.status
    )
    if (isProduced) {
      const lowerFmt = d.format.toLowerCase()
      const isPhotoOrStory =
        lowerFmt.includes('foto') && !lowerFmt.includes('vídeo') && !lowerFmt.includes('video')
      if (!isPhotoOrStory) {
        videosProducedCount += Number(d.quantity ?? 1)
      }
    }

    // Avalia pontualidade comparando data de publicação/envio real contra prazo da campanha ou data de envio planejada
    const camp = campaignById.get(d.campaign_id)
    const finished = ['approved', 'published'].includes(d.status)
    if (finished && camp?.due_date) {
      const deliveredDate = d.publish_date ?? d.submission_date
      if (deliveredDate) {
        deliveriesEvaluatedCount += 1
        if (deliveredDate <= camp.due_date) {
          deliveriesOnTimeCount += 1
        }
      }
    }
  }

  const paidCampaignCount = Math.max(
    paidCampaignsWithRevenue.size,
    filteredCampaigns.filter(
      (c) => c.partnership_type !== 'barter' && c.status !== 'cancelled' && Number(c.agreed_amount) > 0
    ).length
  )

  const averageTicketPerCampaign =
    paidCampaignCount > 0 ? totalRevenueReceived / paidCampaignCount : 0

  const revenueByMonth = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, total]) => ({
      monthKey,
      monthLabel: formatMonthLabel(monthKey),
      total,
    }))

  const revenueByBrand = Array.from(brandMap, ([name, total]) => ({
    name,
    total,
  })).sort((a, b) => b.total - a.total)

  const revenueByPartnership = Array.from(partnershipMap, ([name, total]) => ({
    name,
    total,
  })).sort((a, b) => b.total - a.total)

  return {
    totalRevenueReceived,
    totalExpenses,
    operatingResult: totalRevenueReceived - totalExpenses,
    totalBarterEstimated,
    completedCampaignsCount,
    videosProducedCount,
    deliveriesOnTimeCount,
    deliveriesEvaluatedCount,
    onTimeRatePercent:
      deliveriesEvaluatedCount > 0
        ? Math.round((deliveriesOnTimeCount / deliveriesEvaluatedCount) * 100)
        : null,
    averageTicketPerCampaign,
    revenueByMonth,
    revenueByBrand,
    revenueByPartnership,
    filteredCampaigns,
    filteredPayments,
    filteredExpenses,
  }
}

export async function fetchReportRawData() {
  const supabase = getSupabase()
  const [campaignsRes, deliverablesRes, paymentsRes, expensesRes] = await Promise.all([
    supabase
      .from('campaigns')
      .select('*, brands(id, name, logo_url)')
      .order('created_at', { ascending: false }),
    supabase.from('deliverables').select('*'),
    supabase
      .from('payments')
      .select('*, brands(id, name), campaigns(id, name, partnership_type)')
      .order('expected_date', { ascending: false }),
    supabase
      .from('expenses')
      .select('*')
      .order('expense_date', { ascending: false }),
  ])

  const err =
    campaignsRes.error ||
    deliverablesRes.error ||
    paymentsRes.error ||
    expensesRes.error

  if (err) {
    throw new Error(`Erro ao carregar dados do relatório: ${err.message}`)
  }

  return {
    campaigns: (campaignsRes.data ?? []) as Campaign[],
    deliverables: (deliverablesRes.data ?? []) as Deliverable[],
    payments: (paymentsRes.data ?? []) as Payment[],
    expenses: (expensesRes.data ?? []) as Expense[],
  }
}

export function getDefaultReportFilters(): ReportFilters {
  const todayISO = getSaoPauloTodayISO()
  const year = todayISO.slice(0, 4)
  return {
    startDate: `${year}-01-01`,
    endDate: todayISO,
    brandId: 'all',
    partnershipType: 'all',
  }
}
