import { getSupabase, uploadPublicAsset } from '@/lib/supabase'
import type { Brand, BrandStatus, Campaign, Payment, Product } from '@/types/database'

export interface BrandUpsertInput {
  name: string
  logo_url?: string | null
  segment?: string | null
  website?: string | null
  instagram?: string | null
  contact_name?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  first_contact_date?: string | null
  status: BrandStatus
  notes?: string | null
  relationship_notes?: string | null
}

export interface BrandDetailsBundle {
  brand: Brand
  campaigns: Campaign[]
  payments: Payment[]
  products: Product[]
  metrics: {
    totalBilledReceived: number
    pendingAmount: number
    completedCampaignsCount: number
    receivedProductsCount: number
  }
}

function cleanOptionalText(val?: string | null): string | null {
  if (!val) return null
  const trimmed = val.trim()
  return trimmed.length > 0 ? trimmed : null
}

export async function listBrands(params?: {
  search?: string
  status?: BrandStatus | 'all'
}): Promise<Brand[]> {
  const supabase = getSupabase()
  let query = supabase
    .from('brands')
    .select('*')
    .order('created_at', { ascending: false })

  if (params?.status && params.status !== 'all') {
    query = query.eq('status', params.status)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Erro ao carregar marcas: ${error.message}`)
  }

  const brands = (data ?? []) as Brand[]

  if (params?.search && params.search.trim().length > 0) {
    const term = params.search.trim().toLowerCase()
    return brands.filter((b) =>
      [b.name, b.segment, b.contact_name, b.contact_email, b.instagram]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(term))
    )
  }

  return brands
}

export async function checkDuplicateBrandName(
  userId: string,
  name: string,
  excludeBrandId?: string
): Promise<boolean> {
  const supabase = getSupabase()
  const normalized = name.trim().toLowerCase()

  const { data, error } = await supabase
    .from('brands')
    .select('id, name')
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao verificar duplicidade: ${error.message}`)
  }

  return (data ?? []).some(
    (item) =>
      item.id !== excludeBrandId && item.name.trim().toLowerCase() === normalized
  )
}

export async function createBrand(
  userId: string,
  input: BrandUpsertInput
): Promise<Brand> {
  const supabase = getSupabase()

  const isDuplicate = await checkDuplicateBrandName(userId, input.name)
  if (isDuplicate) {
    throw new Error('Já existe uma marca cadastrada com este nome.')
  }

  const payload = {
    user_id: userId,
    name: input.name.trim(),
    logo_url: cleanOptionalText(input.logo_url),
    segment: cleanOptionalText(input.segment),
    website: cleanOptionalText(input.website),
    instagram: cleanOptionalText(input.instagram),
    contact_name: cleanOptionalText(input.contact_name),
    contact_email: cleanOptionalText(input.contact_email),
    contact_phone: cleanOptionalText(input.contact_phone),
    first_contact_date: cleanOptionalText(input.first_contact_date),
    status: input.status,
    notes: cleanOptionalText(input.notes),
    relationship_notes: cleanOptionalText(input.relationship_notes),
  }

  const { data, error } = await supabase
    .from('brands')
    .insert(payload)
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Já existe uma marca cadastrada com este nome.')
    }
    throw new Error(`Erro ao cadastrar marca: ${error.message}`)
  }

  return data as Brand
}

export async function updateBrand(
  userId: string,
  brandId: string,
  input: Partial<BrandUpsertInput>
): Promise<Brand> {
  const supabase = getSupabase()

  if (input.name !== undefined) {
    const isDuplicate = await checkDuplicateBrandName(userId, input.name, brandId)
    if (isDuplicate) {
      throw new Error('Já existe outra marca cadastrada com este nome.')
    }
  }

  const payload: Record<string, unknown> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.logo_url !== undefined) payload.logo_url = cleanOptionalText(input.logo_url)
  if (input.segment !== undefined) payload.segment = cleanOptionalText(input.segment)
  if (input.website !== undefined) payload.website = cleanOptionalText(input.website)
  if (input.instagram !== undefined) payload.instagram = cleanOptionalText(input.instagram)
  if (input.contact_name !== undefined)
    payload.contact_name = cleanOptionalText(input.contact_name)
  if (input.contact_email !== undefined)
    payload.contact_email = cleanOptionalText(input.contact_email)
  if (input.contact_phone !== undefined)
    payload.contact_phone = cleanOptionalText(input.contact_phone)
  if (input.first_contact_date !== undefined)
    payload.first_contact_date = cleanOptionalText(input.first_contact_date)
  if (input.status !== undefined) payload.status = input.status
  if (input.notes !== undefined) payload.notes = cleanOptionalText(input.notes)
  if (input.relationship_notes !== undefined)
    payload.relationship_notes = cleanOptionalText(input.relationship_notes)

  const { data, error } = await supabase
    .from('brands')
    .update(payload)
    .eq('id', brandId)
    .eq('user_id', userId)
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Já existe outra marca cadastrada com este nome.')
    }
    throw new Error(`Erro ao atualizar marca: ${error.message}`)
  }

  return data as Brand
}

export async function deleteBrand(userId: string, brandId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('brands')
    .delete()
    .eq('id', brandId)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao excluir marca: ${error.message}`)
  }
}

export async function getBrandDetailsBundle(brandId: string): Promise<BrandDetailsBundle> {
  const supabase = getSupabase()

  const [brandRes, campaignsRes, paymentsRes, productsRes] = await Promise.all([
    supabase.from('brands').select('*').eq('id', brandId).maybeSingle(),
    supabase
      .from('campaigns')
      .select('*')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: false }),
    supabase
      .from('payments')
      .select('*')
      .eq('brand_id', brandId)
      .order('expected_date', { ascending: false }),
    supabase
      .from('products')
      .select('*')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: false }),
  ])

  if (brandRes.error) {
    throw new Error(`Erro ao buscar dados da marca: ${brandRes.error.message}`)
  }
  if (!brandRes.data) {
    throw new Error('Marca não encontrada ou você não tem permissão para acessá-la.')
  }

  const campaigns = (campaignsRes.data ?? []) as Campaign[]
  const payments = (paymentsRes.data ?? []) as Payment[]
  const products = (productsRes.data ?? []) as Product[]

  // Permutas NUNCA são somadas ao dinheiro efetivamente recebido ou a receber
  let totalBilledReceived = 0
  let pendingAmount = 0
  const campaignIdsWithPayments = new Set<string>()

  for (const payment of payments) {
    if (payment.campaign_id) campaignIdsWithPayments.add(payment.campaign_id)
    const amount = Number(payment.amount ?? 0)
    const received = Number(payment.amount_received ?? 0)

    if (payment.status === 'received') {
      totalBilledReceived += received > 0 ? received : amount
    } else if (payment.status === 'partially_received') {
      totalBilledReceived += received
      pendingAmount += Math.max(0, amount - received)
    } else if (payment.status === 'pending' || payment.status === 'overdue') {
      pendingAmount += Math.max(0, amount - received)
    }
  }

  // Campanhas com valor combinado que ainda não tiveram lançamento no financeiro contam como pendentes
  for (const camp of campaigns) {
    if (
      camp.status !== 'cancelled' &&
      camp.partnership_type !== 'barter' &&
      Number(camp.agreed_amount ?? 0) > 0 &&
      !campaignIdsWithPayments.has(camp.id)
    ) {
      pendingAmount += Number(camp.agreed_amount)
    }
  }

  const completedCampaignsCount = campaigns.filter(
    (c) => c.status === 'delivered' || c.status === 'approved'
  ).length

  const receivedProductsCount = products.filter((p) =>
    ['received', 'pending_content', 'content_produced', 'finished'].includes(p.status)
  ).length

  return {
    brand: brandRes.data as Brand,
    campaigns,
    payments,
    products,
    metrics: {
      totalBilledReceived,
      pendingAmount,
      completedCampaignsCount,
      receivedProductsCount,
    },
  }
}

export async function uploadBrandLogo(userId: string, file: File): Promise<string> {
  return uploadPublicAsset({
    bucket: 'brand-logos',
    userId,
    file,
  })
}
