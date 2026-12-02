import { CREORA_TIMEZONE, diffDaysFromToday, getSaoPauloTodayISO } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import type {
  AppNotification,
  Brand,
  CalendarEvent,
  Campaign,
  Deliverable,
  Payment,
  Product,
  TaskItem,
} from '@/types/database'

export interface SmartAlert {
  id: string
  severity: 'warning' | 'danger' | 'info'
  title: string
  description: string
  actionLabel: string
  actionUrl: string
}

export interface MonthlyChartPoint {
  monthKey: string
  monthLabel: string
  recebido: number
  pendente: number
}

export interface DashboardSummary {
  totalBrandsCount: number
  activeBrandsCount: number
  activeCampaignsCount: number
  scheduledRecordingsCount: number
  pendingDeliveriesCount: number
  awaitingApprovalsCount: number
  pendingPaymentsCount: number
  monthlyRevenueReceived: number
  totalReceivableAmount: number
  monthlyChart: MonthlyChartPoint[]
  hasAnyFinancialData: boolean
  upcomingEvents: CalendarEvent[]
  upcomingTasks: TaskItem[]
  smartAlerts: SmartAlert[]
}

const ACTIVE_CAMPAIGN_STATUSES = [
  'planning',
  'awaiting_product',
  'in_production',
  'recording',
  'editing',
  'sent_for_approval',
  'awaiting_adjustments',
]

function getLastSixMonthsKeys(todayISO: string): Array<{ key: string; label: string }> {
  const [year, month] = todayISO.split('-').map(Number)
  const result: Array<{ key: string; label: string }> = []

  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 15, 12, 0, 0))
    const key = new Intl.DateTimeFormat('en-CA', {
      timeZone: CREORA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
    }).format(d)

    const shortMonth = new Intl.DateTimeFormat('pt-BR', {
      timeZone: CREORA_TIMEZONE,
      month: 'short',
    })
      .format(d)
      .replace('.', '')

    const capitalized = shortMonth.charAt(0).toUpperCase() + shortMonth.slice(1)
    result.push({ key, label: capitalized })
  }

  return result
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const supabase = getSupabase()
  const todayISO = getSaoPauloTodayISO()
  const currentMonthPrefix = todayISO.slice(0, 7)

  const [
    brandsRes,
    campaignsRes,
    deliverablesRes,
    eventsRes,
    tasksRes,
    paymentsRes,
    productsRes,
    contractsRes,
  ] = await Promise.all([
    supabase.from('brands').select('id, name, status'),
    supabase
      .from('campaigns')
      .select('id, name, brand_id, status, due_date, agreed_amount, partnership_type, created_at'),
    supabase
      .from('deliverables')
      .select('*, campaigns(id, name, brands(name))')
      .order('submission_date', { ascending: true }),
    supabase
      .from('calendar_events')
      .select('*, brands(id, name)')
      .gte('event_date', todayISO)
      .eq('status', 'scheduled')
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(12),
    supabase
      .from('tasks')
      .select('*, brands(id, name)')
      .neq('status', 'completed')
      .order('due_date', { ascending: true })
      .limit(8),
    supabase.from('payments').select('*, brands(id, name)'),
    supabase.from('products').select('*, brands(id, name)'),
    supabase
      .from('contracts')
      .select('id, title, end_date, image_rights_end_date, status')
      .eq('status', 'active'),
  ])

  const firstError =
    brandsRes.error ||
    campaignsRes.error ||
    deliverablesRes.error ||
    eventsRes.error ||
    tasksRes.error ||
    paymentsRes.error ||
    productsRes.error ||
    contractsRes.error

  if (firstError) {
    throw new Error(`Erro ao carregar indicadores do Dashboard: ${firstError.message}`)
  }

  const brands = (brandsRes.data ?? []) as Pick<Brand, 'id' | 'name' | 'status'>[]
  const campaigns = (campaignsRes.data ?? []) as Array<
    Pick<
      Campaign,
      | 'id'
      | 'name'
      | 'brand_id'
      | 'status'
      | 'due_date'
      | 'agreed_amount'
      | 'partnership_type'
      | 'created_at'
    >
  >
  const deliverables = (deliverablesRes.data ?? []) as Deliverable[]
  const events = (eventsRes.data ?? []) as CalendarEvent[]
  const tasks = (tasksRes.data ?? []) as TaskItem[]
  const payments = (paymentsRes.data ?? []) as Payment[]
  const products = (productsRes.data ?? []) as Product[]

  // 1. Indicadores Principais
  const activeBrandsCount = brands.filter((b) => b.status === 'active').length
  const activeCampaignsCount = campaigns.filter((c) =>
    ACTIVE_CAMPAIGN_STATUSES.includes(c.status)
  ).length

  const scheduledRecordingsCount = events.filter(
    (e) => e.event_type === 'recording' && e.status === 'scheduled'
  ).length

  const pendingDeliveriesCount = deliverables.filter((d) =>
    ['pending', 'recording', 'editing', 'awaiting_adjustments'].includes(d.status)
  ).length

  const awaitingApprovalsCount =
    campaigns.filter((c) => c.status === 'sent_for_approval').length +
    deliverables.filter((d) => d.status === 'sent_for_approval').length

  // Financeiro (exclusivamente valores monetários reais; permutas jamais entram aqui)
  let pendingPaymentsCount = 0
  let monthlyRevenueReceived = 0
  let totalReceivableAmount = 0

  const sixMonths = getLastSixMonthsKeys(todayISO)
  const chartMap = new Map<string, MonthlyChartPoint>()
  for (const m of sixMonths) {
    chartMap.set(m.key, {
      monthKey: m.key,
      monthLabel: m.label,
      recebido: 0,
      pendente: 0,
    })
  }

  const campaignIdsWithPayments = new Set<string>()
  for (const p of payments) {
    if (p.campaign_id) campaignIdsWithPayments.add(p.campaign_id)
    const amount = Number(p.amount ?? 0)
    const receivedVal =
      p.status === 'received'
        ? Number(p.amount_received || p.amount || 0)
        : Number(p.amount_received ?? 0)
    const remaining = Math.max(0, amount - receivedVal)

    const isOverdueByDate =
      p.status !== 'received' && p.expected_date && p.expected_date < todayISO

    if (p.status !== 'received' && remaining > 0) {
      pendingPaymentsCount += 1
      totalReceivableAmount += remaining
    }

    const effectiveReceivedMonth = (p.received_date ?? p.expected_date ?? '').slice(0, 7)
    const expectedMonth = (p.expected_date ?? '').slice(0, 7)

    if (receivedVal > 0 && effectiveReceivedMonth === currentMonthPrefix) {
      monthlyRevenueReceived += receivedVal
    }

    if (receivedVal > 0 && chartMap.has(effectiveReceivedMonth)) {
      chartMap.get(effectiveReceivedMonth)!.recebido += receivedVal
    }

    if ((p.status !== 'received' || isOverdueByDate) && remaining > 0 && chartMap.has(expectedMonth)) {
      chartMap.get(expectedMonth)!.pendente += remaining
    }
  }

  // Campanhas com valor combinado sem lançamento manual no financeiro contam em valores a receber
  for (const c of campaigns) {
    const agreed = Number(c.agreed_amount ?? 0)
    if (
      c.status !== 'cancelled' &&
      c.partnership_type !== 'barter' &&
      agreed > 0 &&
      !campaignIdsWithPayments.has(c.id)
    ) {
      pendingPaymentsCount += 1
      totalReceivableAmount += agreed
      const refMonth = (c.due_date ?? c.created_at).slice(0, 7)
      if (chartMap.has(refMonth)) {
        chartMap.get(refMonth)!.pendente += agreed
      }
    }
  }

  // 2. Alertas Inteligentes baseados em dados reais
  const smartAlerts: SmartAlert[] = []

  // Alerta A: Gravação hoje ou amanhã
  for (const ev of events) {
    if (ev.event_type === 'recording') {
      const diff = diffDaysFromToday(ev.event_date)
      if (diff === 0 || diff === 1) {
        smartAlerts.push({
          id: `rec-${ev.id}`,
          severity: 'info',
          title:
            diff === 0
              ? `Você tem uma gravação hoje: ${ev.title}`
              : `Você tem uma gravação amanhã: ${ev.title}`,
          description: ev.brands?.name
            ? `Marca vinculada: ${ev.brands.name}`
            : 'Confira os horários e preparativos na sua agenda.',
          actionLabel: 'Ver agenda',
          actionUrl: '/agenda',
        })
      }
    }
  }

  // Alerta B: Entrega vencendo em até 2 dias ou atrasada
  for (const del of deliverables) {
    if (['approved', 'published'].includes(del.status) || !del.submission_date) continue
    const diff = diffDaysFromToday(del.submission_date)
    if (diff !== null && diff <= 2) {
      smartAlerts.push({
        id: `del-${del.id}`,
        severity: diff < 0 ? 'danger' : 'warning',
        title:
          diff < 0
            ? `Entrega em atraso: ${del.title}`
            : diff === 0
              ? `Uma entrega vence hoje: ${del.title}`
              : `Uma entrega vence em ${diff} ${diff === 1 ? 'dia' : 'dias'}: ${del.title}`,
        description: del.campaigns?.name
          ? `Campanha: ${del.campaigns.name}`
          : 'Verifique os detalhes do entregável.',
        actionLabel: 'Ver campanhas',
        actionUrl: '/campanhas',
      })
    }
  }

  // Alerta C: Pagamentos atrasados
  const overduePayments = payments.filter((p) => {
    if (p.status === 'received') return false
    if (p.status === 'overdue') return true
    return Boolean(p.expected_date && p.expected_date < todayISO)
  })

  if (overduePayments.length > 0) {
    smartAlerts.push({
      id: 'overdue-payments',
      severity: 'danger',
      title:
        overduePayments.length === 1
          ? `Existe 1 pagamento atrasado (${overduePayments[0].description})`
          : `Existem ${overduePayments.length} pagamentos atrasados`,
      description: 'Acompanhe as cobranças pendentes no módulo financeiro.',
      actionLabel: 'Abrir financeiro',
      actionUrl: '/financeiro',
    })
  }

  // Alerta D: Produto recebido sem gravação agendada
  const recordingBrandIds = new Set(
    events
      .filter((e) => e.event_type === 'recording')
      .map((e) => e.brand_id)
      .filter(Boolean)
  )
  const recordingCampaignIds = new Set(
    events
      .filter((e) => e.event_type === 'recording')
      .map((e) => e.campaign_id)
      .filter(Boolean)
  )

  for (const prod of products) {
    if (prod.status === 'received' || prod.status === 'pending_content') {
      const hasRecording =
        (prod.campaign_id && recordingCampaignIds.has(prod.campaign_id)) ||
        recordingBrandIds.has(prod.brand_id)

      if (!hasRecording) {
        smartAlerts.push({
          id: `prod-${prod.id}`,
          severity: 'warning',
          title: `Você recebeu "${prod.name}" e ainda não agendou a gravação`,
          description: prod.brands?.name
            ? `Enviado por ${prod.brands.name}`
            : 'Agende a produção do conteúdo para manter seus prazos em dia.',
          actionLabel: 'Ver produtos',
          actionUrl: '/produtos',
        })
      }
    }
  }

  // Alerta E: Contratos e uso de imagem próximos do vencimento
  for (const ct of contractsRes.data ?? []) {
    const endDiff = diffDaysFromToday(ct.end_date)
    if (endDiff !== null && endDiff <= 15) {
      smartAlerts.push({
        id: `ct-end-${ct.id}`,
        severity: endDiff < 0 ? 'danger' : 'warning',
        title:
          endDiff < 0
            ? `Contrato vencido: ${ct.title}`
            : `Contrato vence em ${endDiff} dias: ${ct.title}`,
        description: 'Confira vigência e possível renovação no módulo de Contratos.',
        actionLabel: 'Ver contratos',
        actionUrl: '/contratos',
      })
    }

    const imgDiff = diffDaysFromToday(ct.image_rights_end_date)
    if (imgDiff !== null && imgDiff <= 15) {
      smartAlerts.push({
        id: `ct-img-${ct.id}`,
        severity: imgDiff < 0 ? 'danger' : 'warning',
        title:
          imgDiff < 0
            ? `Direito de uso de imagem expirado: ${ct.title}`
            : `Uso de imagem termina em ${imgDiff} dias: ${ct.title}`,
        description: 'Avalie renovação de direitos de imagem com a marca.',
        actionLabel: 'Ver contratos',
        actionUrl: '/contratos',
      })
    }
  }

  return {
    totalBrandsCount: brands.length,
    activeBrandsCount,
    activeCampaignsCount,
    scheduledRecordingsCount,
    pendingDeliveriesCount,
    awaitingApprovalsCount,
    pendingPaymentsCount,
    monthlyRevenueReceived,
    totalReceivableAmount,
    monthlyChart: Array.from(chartMap.values()),
    hasAnyFinancialData: payments.length > 0,
    upcomingEvents: events.slice(0, 5),
    upcomingTasks: tasks.slice(0, 5),
    smartAlerts: smartAlerts.slice(0, 6),
  }
}

export async function listNotifications(): Promise<AppNotification[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    throw new Error(`Erro ao carregar notificações: ${error.message}`)
  }

  return (data ?? []) as AppNotification[]
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId)

  if (error) {
    throw new Error(`Erro ao atualizar notificação: ${error.message}`)
  }
}

export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('is_read', false)

  if (error) {
    throw new Error(`Erro ao marcar notificações como lidas: ${error.message}`)
  }
}
