import { getSupabase, uploadPublicAsset } from '@/lib/supabase'
import type { Product, ProductStatus } from '@/types/database'

export interface ProductInput {
  brand_id: string
  campaign_id?: string | null
  name: string
  photo_url?: string | null
  estimated_value: number
  shipped_date?: string | null
  received_date?: string | null
  tracking_code?: string | null
  content_due_date?: string | null
  status: ProductStatus
  notes?: string | null
}

function clean(value?: string | null): string | null {
  const v = value?.trim()
  return v ? v : null
}

export async function listProducts(): Promise<Product[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('products')
    .select('*, brands(id, name), campaigns(id, name)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar produtos: ${error.message}`)
  return (data ?? []) as Product[]
}

export async function createProduct(
  userId: string,
  input: ProductInput
): Promise<Product> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('products')
    .insert({
      user_id: userId,
      brand_id: input.brand_id,
      campaign_id: clean(input.campaign_id),
      name: input.name.trim(),
      photo_url: clean(input.photo_url),
      estimated_value: input.estimated_value,
      shipped_date: clean(input.shipped_date),
      received_date: clean(input.received_date),
      tracking_code: clean(input.tracking_code),
      content_due_date: clean(input.content_due_date),
      status: input.status,
      notes: clean(input.notes),
    })
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) throw new Error(`Erro ao cadastrar produto: ${error.message}`)
  return data as Product
}

export async function updateProduct(
  userId: string,
  productId: string,
  input: ProductInput
): Promise<Product> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('products')
    .update({
      brand_id: input.brand_id,
      campaign_id: clean(input.campaign_id),
      name: input.name.trim(),
      photo_url: clean(input.photo_url),
      estimated_value: input.estimated_value,
      shipped_date: clean(input.shipped_date),
      received_date: clean(input.received_date),
      tracking_code: clean(input.tracking_code),
      content_due_date: clean(input.content_due_date),
      status: input.status,
      notes: clean(input.notes),
    })
    .eq('id', productId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) throw new Error(`Erro ao atualizar produto: ${error.message}`)
  return data as Product
}

export async function updateProductStatus(
  userId: string,
  productId: string,
  status: ProductStatus
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('products')
    .update({ status })
    .eq('id', productId)
    .eq('user_id', userId)

  if (error) throw new Error(`Erro ao atualizar status do produto: ${error.message}`)
}

export async function deleteProduct(userId: string, productId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir produto: ${error.message}`)
}

export async function uploadProductPhoto(userId: string, file: File): Promise<string> {
  return uploadPublicAsset({
    bucket: 'product-photos',
    userId,
    file,
  })
}
