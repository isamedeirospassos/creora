import { diffDaysFromToday, getSaoPauloTodayISO } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import type { NotificationPreferences } from '@/types/database'

interface PendingNotificationPayload {
  user_id: string
  type: string
  title: string
  message: string
  action_url: string
  dedupe_key: string
}

/**
 * Gera e persiste notificações internas reais na tabela `notifications`
 * respeitando as preferências da usuária e evitando duplicidade via `dedupe_key`.
 */
export async function syncAutomatedNotifications(params: {
  userId: string
  preferences: NotificationPreferences
}): Promise<void> {
  const supabase = getSupabase()
  const todayISO = getSaoPauloTodayISO()

  const [eventsRes, deliverablesRes, paymentsRes, productsRes, contractsRes, campaignsRes] =
    await Promise.all([
      supabase
        .from('calendar_events')
        .select('id, title, event_type, event_date, brand_id, campaign_id, brands(name)')
        .eq('status', 'scheduled')
        .gte('event_date', todayISO),
      supabase
        .from('deliverables')
        .select('id, title, submission_date, status, campaigns(name)')
        .in('status', [
          'pending',
          'recording',
          'editing',
          'sent_for_approval',
          'awaiting_adjustments',
        ]),
      supabase
        .from('payments')
        .select('id, description, expected_date, status')
        .neq('status', 'received'),
      supabase
        .from('products')
        .select('id, name, brand_id, campaign_id, status, brands(name)')
        .in('status', ['received', 'pending_content']),
      supabase
        .from('contracts')
        .select('id, title, end_date, image_rights_end_date, status')
        .eq('status', 'active'),
      supabase
        .from('campaigns')
        .select('id, name, status')
        .eq('status', 'sent_for_approval'),
    ])

  if (
    eventsRes.error ||
    deliverablesRes.error ||
    paymentsRes.error ||
    productsRes.error ||
    contractsRes.error ||
    campaignsRes.error
  ) {
    return
  }

  const candidates: PendingNotificationPayload[] = []
  const prefs = params.preferences

  const events = eventsRes.data ?? []
  const deliverables = deliverablesRes.data ?? []
  const payments = paymentsRes.data ?? []
  const products = productsRes.data ?? []
  const contracts = contractsRes.data ?? []
  const approvalCampaigns = campaignsRes.data ?? []

  // 1. Gravações próximas (hoje ou amanhã)
  if (prefs.upcoming_recordings) {
    for (const ev of events) {
      if (ev.event_type !== 'recording') continue
      const diff = diffDaysFromToday(ev.event_date)
      if (diff === 0 || diff === 1) {
        candidates.push({
          user_id: params.userId,
          type: 'upcoming_recording',
          title:
            diff === 0
              ? `Gravação hoje: ${ev.title}`
              : `Gravação amanhã: ${ev.title}`,
          message: 'Prepare o produto, roteiro e iluminação para sua gravação.',
          action_url: '/agenda',
          dedupe_key: `rec:${ev.id}:${ev.event_date}`,
        })
      }
    }
  }

  // 2. Entregas próximas do prazo (<= 2 dias) ou atrasadas
  if (prefs.upcoming_deliveries) {
    for (const d of deliverables) {
      if (!d.submission_date || d.status === 'sent_for_approval') continue
      const diff = diffDaysFromToday(d.submission_date)
      if (diff !== null && diff <= 2) {
        candidates.push({
          user_id: params.userId,
          type: 'upcoming_delivery',
          title:
            diff < 0
              ? `Entrega atrasada: ${d.title}`
              : diff === 0
                ? `Entrega vence hoje: ${d.title}`
                : `Entrega vence em ${diff} ${diff === 1 ? 'dia' : 'dias'}: ${d.title}`,
          message: 'Acesse suas campanhas para enviar o conteúdo ou atualizar o prazo.',
          action_url: '/campanhas',
          dedupe_key: `del:${d.id}:${d.submission_date}:${diff < 0 ? 'late' : 'due'}`,
        })
      }
    }
  }

  // 3. Pagamentos atrasados
  if (prefs.overdue_payments) {
    for (const p of payments) {
      if (p.status === 'overdue' || (p.expected_date && p.expected_date < todayISO)) {
        candidates.push({
          user_id: params.userId,
          type: 'overdue_payment',
          title: `Pagamento atrasado: ${p.description}`,
          message: 'Verifique este recebimento em aberto no módulo Financeiro.',
          action_url: '/financeiro',
          dedupe_key: `pay:${p.id}:${p.expected_date}`,
        })
      }
    }
  }

  // 4. Produtos recebidos sem gravação agendada
  if (prefs.products_without_recording) {
    const recBrands = new Set(
      events
        .filter((e) => e.event_type === 'recording')
        .map((e) => e.brand_id)
        .filter(Boolean)
    )
    const recCampaigns = new Set(
      events
        .filter((e) => e.event_type === 'recording')
        .map((e) => e.campaign_id)
        .filter(Boolean)
    )

    for (const prod of products) {
      const hasRec =
        (prod.campaign_id && recCampaigns.has(prod.campaign_id)) ||
        recBrands.has(prod.brand_id)
      if (!hasRec) {
        candidates.push({
          user_id: params.userId,
          type: 'product_without_recording',
          title: `Produto sem gravação: ${prod.name}`,
          message: 'Você já recebeu este produto, mas ainda não agendou a gravação.',
          action_url: '/produtos',
          dedupe_key: `prod:${prod.id}:no_rec`,
        })
      }
    }
  }

  // 5. Contratos e direitos de imagem próximos do vencimento (<= 15 dias)
  if (prefs.expiring_contracts) {
    for (const ct of contracts) {
      const endDiff = diffDaysFromToday(ct.end_date)
      if (endDiff !== null && endDiff <= 15) {
        candidates.push({
          user_id: params.userId,
          type: 'expiring_contract',
          title:
            endDiff < 0
              ? `Contrato vencido: ${ct.title}`
              : `Contrato vence em ${endDiff} dias: ${ct.title}`,
          message: 'Revise a renovação ou encerramento no módulo de Contratos.',
          action_url: '/contratos',
          dedupe_key: `ct_end:${ct.id}:${ct.end_date}`,
        })
      }

      const imgDiff = diffDaysFromToday(ct.image_rights_end_date)
      if (imgDiff !== null && imgDiff <= 15) {
        candidates.push({
          user_id: params.userId,
          type: 'expiring_image_rights',
          title:
            imgDiff < 0
              ? `Direito de imagem expirado: ${ct.title}`
              : `Uso de imagem termina em ${imgDiff} dias: ${ct.title}`,
          message: 'Confira o prazo de veiculação autorizado para esta marca.',
          action_url: '/contratos',
          dedupe_key: `ct_img:${ct.id}:${ct.image_rights_end_date}`,
        })
      }
    }
  }

  // 6. Aprovações pendentes
  if (prefs.pending_approvals) {
    for (const camp of approvalCampaigns) {
      candidates.push({
        user_id: params.userId,
        type: 'pending_approval',
        title: `Aprovação pendente: ${camp.name}`,
        message: 'Campanha enviada e aguardando retorno da marca.',
        action_url: `/campanhas/${camp.id}`,
        dedupe_key: `appr_camp:${camp.id}`,
      })
    }
  }

  if (candidates.length === 0) return

  // Insere ignorando duplicatas existentes pela constraint UNIQUE (user_id, dedupe_key)
  await supabase
    .from('notifications')
    .upsert(candidates, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true })
}
