import { getSaoPauloTodayISO } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import type {
  Campaign,
  CampaignStatus,
  Deliverable,
  DeliverableStatus,
  PartnershipType,
  Payment,
} from '@/types/database'

export interface CampaignInput {
  brand_id: string
  name: string
  partnership_type: PartnershipType
  start_date?: string | null
  due_date?: string | null
  agreed_amount: number
  barter_value: number
  briefing?: string | null
  contract_id?: string | null
  notes?: string | null
  status: CampaignStatus
}

export interface CampaignWithStats extends Campaign {
  deliverablesTotal: number
  deliverablesDone: number
}

export interface DeliverableInput {
  title: string
  format: string
  quantity: number
  recording_date?: string | null
  editing_date?: string | null
  submission_date?: string | null
  publish_date?: string | null
  status: DeliverableStatus
  content_url?: string | null
  brand_feedback?: string | null
}

const DONE_DELIVERABLE: DeliverableStatus[] = ['approved', 'published']

function clean(value?: string | null): string | null {
  const v = value?.trim()
  return v ? v : null
}

function buildCampaignPayload(input: CampaignInput) {
  // Permuta nunca se mistura com dinheiro: cada tipo zera o campo que não se aplica.
  const agreed = input.partnership_type === 'barter' ? 0 : input.agreed_amount
  const barter = input.partnership_type === 'paid' ? 0 : input.barter_value

  return {
    brand_id: input.brand_id,
    name: input.name.trim(),
    partnership_type: input.partnership_type,
    start_date: clean(input.start_date),
    due_date: clean(input.due_date),
    agreed_amount: agreed,
    barter_value: barter,
    briefing: clean(input.briefing),
    contract_id: clean(input.contract_id),
    notes: clean(input.notes),
    status: input.status,
  }
}

async function assertUniqueCampaignName(
  userId: string,
  brandId: string,
  name: string,
  excludeId?: string
) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('campaigns')
    .select('id, name')
    .eq('user_id', userId)
    .eq('brand_id', brandId)

  if (error) throw new Error(`Erro ao verificar duplicidade: ${error.message}`)

  const normalized = name.trim().toLowerCase()
  const duplicated = (data ?? []).some(
    (c) => c.id !== excludeId && c.name.trim().toLowerCase() === normalized
  )
  if (duplicated) throw new Error('Esta marca já possui uma campanha com este nome.')
}

export async function listCampaigns(): Promise<CampaignWithStats[]> {
  const supabase = getSupabase()
  const [campaignsRes, deliverablesRes] = await Promise.all([
    supabase
      .from('campaigns')
      .select('*, brands(id, name, logo_url)')
      .order('created_at', { ascending: false }),
    supabase.from('deliverables').select('id, campaign_id, status'),
  ])

  if (campaignsRes.error) {
    throw new Error(`Erro ao carregar campanhas: ${campaignsRes.error.message}`)
  }
  if (deliverablesRes.error) {
    throw new Error(`Erro ao carregar entregáveis: ${deliverablesRes.error.message}`)
  }

  const stats = new Map<string, { total: number; done: number }>()
  for (const d of deliverablesRes.data ?? []) {
    const s = stats.get(d.campaign_id) ?? { total: 0, done: 0 }
    s.total += 1
    if (DONE_DELIVERABLE.includes(d.status as DeliverableStatus)) s.done += 1
    stats.set(d.campaign_id, s)
  }

  return ((campaignsRes.data ?? []) as Campaign[]).map((c) => ({
    ...c,
    deliverablesTotal: stats.get(c.id)?.total ?? 0,
    deliverablesDone: stats.get(c.id)?.done ?? 0,
  }))
}

export async function getCampaignBundle(campaignId: string): Promise<{
  campaign: Campaign
  deliverables: Deliverable[]
  payments: Payment[]
}> {
  const supabase = getSupabase()
  const [campaignRes, deliverablesRes, paymentsRes] = await Promise.all([
    supabase
      .from('campaigns')
      .select('*, brands(id, name, logo_url)')
      .eq('id', campaignId)
      .maybeSingle(),
    supabase
      .from('deliverables')
      .select('*')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: true }),
    supabase
      .from('payments')
      .select('*, brands(id, name), campaigns(id, name, partnership_type)')
      .eq('campaign_id', campaignId)
      .order('expected_date', { ascending: true }),
  ])

  if (campaignRes.error) throw new Error(`Erro ao carregar campanha: ${campaignRes.error.message}`)
  if (!campaignRes.data) throw new Error('Campanha não encontrada ou sem permissão de acesso.')
  if (deliverablesRes.error) {
    throw new Error(`Erro ao carregar entregáveis: ${deliverablesRes.error.message}`)
  }
  if (paymentsRes.error) {
    throw new Error(`Erro ao carregar pagamentos da campanha: ${paymentsRes.error.message}`)
  }

  return {
    campaign: campaignRes.data as Campaign,
    deliverables: (deliverablesRes.data ?? []) as Deliverable[],
    payments: (paymentsRes.data ?? []) as Payment[],
  }
}

export async function listContractsByBrand(
  brandId: string
): Promise<Array<{ id: string; title: string }>> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('contracts')
    .select('id, title')
    .eq('brand_id', brandId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(`Erro ao carregar contratos: ${error.message}`)
  return data ?? []
}

async function syncCampaignReceivable(userId: string, campaign: Campaign): Promise<void> {
  const supabase = getSupabase()
  const agreed = Number(campaign.agreed_amount ?? 0)
  const shouldHaveReceivable =
    campaign.partnership_type !== 'barter' &&
    agreed > 0 &&
    campaign.status !== 'cancelled'

  const { data: existing } = await supabase
    .from('payments')
    .select('id, description, status, amount_received')
    .eq('campaign_id', campaign.id)
    .eq('user_id', userId)

  const existingList = existing ?? []

  if (!shouldHaveReceivable) {
    if (
      existingList.length === 1 &&
      existingList[0].status === 'pending' &&
      Number(existingList[0].amount_received ?? 0) === 0 &&
      existingList[0].description.startsWith('Cachê: ')
    ) {
      await supabase.from('payments').delete().eq('id', existingList[0].id)
    }
    return
  }

  const expectedDate = campaign.due_date || getSaoPauloTodayISO()
  const description = `Cachê: ${campaign.name}`
  const category = campaign.partnership_type === 'affiliate' ? 'affiliate' : 'paid_campaign'

  if (existingList.length === 0) {
    await supabase.from('payments').insert({
      user_id: userId,
      brand_id: campaign.brand_id,
      campaign_id: campaign.id,
      category,
      description,
      amount: agreed,
      amount_received: 0,
      expected_date: expectedDate,
      status: 'pending',
    })
    return
  }

  if (
    existingList.length === 1 &&
    existingList[0].status === 'pending' &&
    Number(existingList[0].amount_received ?? 0) === 0 &&
    existingList[0].description.startsWith('Cachê: ')
  ) {
    await supabase
      .from('payments')
      .update({
        brand_id: campaign.brand_id,
        category,
        description,
        amount: agreed,
        expected_date: expectedDate,
      })
      .eq('id', existingList[0].id)
  }
}

export async function confirmCampaignQuickReceipt(
  userId: string,
  campaign: Campaign
): Promise<Payment> {
  const supabase = getSupabase()
  const todayISO = getSaoPauloTodayISO()
  const agreed = Number(campaign.agreed_amount ?? 0)

  const { data: existing } = await supabase
    .from('payments')
    .select('*')
    .eq('campaign_id', campaign.id)
    .eq('user_id', userId)
    .order('expected_date', { ascending: true })

  const list = (existing ?? []) as Payment[]
  const openPayment = list.find((p) => p.status !== 'received')

  if (openPayment) {
    const { data: updated, error } = await supabase
      .from('payments')
      .update({
        amount_received: Number(openPayment.amount),
        status: 'received',
        received_date: todayISO,
      })
      .eq('id', openPayment.id)
      .eq('user_id', userId)
      .select('*, brands(id, name), campaigns(id, name, partnership_type)')
      .single()

    if (error) throw new Error(`Erro ao confirmar recebimento: ${error.message}`)
    return updated as Payment
  }

  const { data: created, error } = await supabase
    .from('payments')
    .insert({
      user_id: userId,
      brand_id: campaign.brand_id,
      campaign_id: campaign.id,
      category: campaign.partnership_type === 'affiliate' ? 'affiliate' : 'paid_campaign',
      description: `Cachê: ${campaign.name}`,
      amount: agreed,
      amount_received: agreed,
      expected_date: campaign.due_date || todayISO,
      received_date: todayISO,
      status: 'received',
    })
    .select('*, brands(id, name), campaigns(id, name, partnership_type)')
    .single()

  if (error) throw new Error(`Erro ao registrar recebimento: ${error.message}`)
  return created as Payment
}

export async function createCampaign(userId: string, input: CampaignInput): Promise<Campaign> {
  await assertUniqueCampaignName(userId, input.brand_id, input.name)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('campaigns')
    .insert({ user_id: userId, ...buildCampaignPayload(input) })
    .select('*, brands(id, name, logo_url)')
    .single()

  if (error) {
    if (error.code === '23505') throw new Error('Esta marca já possui uma campanha com este nome.')
    throw new Error(`Erro ao cadastrar campanha: ${error.message}`)
  }
  const campaign = data as Campaign
  await syncCampaignReceivable(userId, campaign).catch(() => {})
  return campaign
}

export async function updateCampaign(
  userId: string,
  campaignId: string,
  input: CampaignInput
): Promise<Campaign> {
  await assertUniqueCampaignName(userId, input.brand_id, input.name, campaignId)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('campaigns')
    .update(buildCampaignPayload(input))
    .eq('id', campaignId)
    .eq('user_id', userId)
    .select('*, brands(id, name, logo_url)')
    .single()

  if (error) {
    if (error.code === '23505') throw new Error('Esta marca já possui uma campanha com este nome.')
    throw new Error(`Erro ao atualizar campanha: ${error.message}`)
  }
  const campaign = data as Campaign
  await syncCampaignReceivable(userId, campaign).catch(() => {})
  return campaign
}

export async function updateCampaignStatus(
  userId: string,
  campaignId: string,
  status: CampaignStatus
): Promise<void> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('campaigns')
    .update({ status })
    .eq('id', campaignId)
    .eq('user_id', userId)
    .select('*, brands(id, name, logo_url)')
    .single()
  if (error) throw new Error(`Erro ao atualizar status: ${error.message}`)
  if (data) {
    await syncCampaignReceivable(userId, data as Campaign).catch(() => {})
  }
}

export async function deleteCampaign(userId: string, campaignId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('campaigns')
    .delete()
    .eq('id', campaignId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir campanha: ${error.message}`)
}

function buildDeliverablePayload(input: DeliverableInput) {
  const format = input.format.trim()
  const title = input.title.trim() || `${input.quantity}x ${format}`
  return {
    title,
    format,
    quantity: input.quantity,
    recording_date: clean(input.recording_date),
    editing_date: clean(input.editing_date),
    submission_date: clean(input.submission_date),
    publish_date: clean(input.publish_date),
    status: input.status,
    content_url: clean(input.content_url),
    brand_feedback: clean(input.brand_feedback),
  }
}

export async function createDeliverable(
  userId: string,
  campaignId: string,
  input: DeliverableInput
): Promise<Deliverable> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('deliverables')
    .insert({ user_id: userId, campaign_id: campaignId, ...buildDeliverablePayload(input) })
    .select('*')
    .single()
  if (error) throw new Error(`Erro ao cadastrar entregável: ${error.message}`)
  return data as Deliverable
}

export async function updateDeliverable(
  userId: string,
  deliverableId: string,
  input: DeliverableInput
): Promise<Deliverable> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('deliverables')
    .update(buildDeliverablePayload(input))
    .eq('id', deliverableId)
    .eq('user_id', userId)
    .select('*')
    .single()
  if (error) throw new Error(`Erro ao atualizar entregável: ${error.message}`)
  return data as Deliverable
}

export async function updateDeliverableStatus(
  userId: string,
  deliverableId: string,
  status: DeliverableStatus
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('deliverables')
    .update({ status })
    .eq('id', deliverableId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao atualizar status: ${error.message}`)
}

export async function deleteDeliverable(userId: string, deliverableId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('deliverables')
    .delete()
    .eq('id', deliverableId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir entregável: ${error.message}`)
}
