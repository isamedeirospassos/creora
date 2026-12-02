import { getSupabase, uploadPublicAsset } from '@/lib/supabase'
import type { Idea, IdeaStatus, Script, ScriptStatus } from '@/types/database'

export interface IdeaInput {
  title: string
  category?: string | null
  description?: string | null
  reference_text?: string | null
  reference_url?: string | null
  image_url?: string | null
  brand_id?: string | null
  campaign_id?: string | null
  status: IdeaStatus
}

export interface ScriptInput {
  idea_id?: string | null
  brand_id?: string | null
  campaign_id?: string | null
  title: string
  hook?: string | null
  body?: string | null
  product_benefits?: string | null
  cta?: string | null
  caption?: string | null
  hashtags?: string | null
  notes?: string | null
  status: ScriptStatus
}

function clean(value?: string | null): string | null {
  const v = value?.trim()
  return v ? v : null
}

export async function listIdeas(): Promise<Idea[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('ideas')
    .select('*, brands(id, name), campaigns(id, name)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar ideias: ${error.message}`)
  return (data ?? []) as Idea[]
}

export async function createIdea(userId: string, input: IdeaInput): Promise<Idea> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('ideas')
    .insert({
      user_id: userId,
      title: input.title.trim(),
      category: clean(input.category),
      description: clean(input.description),
      reference_text: clean(input.reference_text),
      reference_url: clean(input.reference_url),
      image_url: clean(input.image_url),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      status: input.status,
    })
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) throw new Error(`Erro ao salvar ideia: ${error.message}`)
  return data as Idea
}

export async function updateIdea(
  userId: string,
  ideaId: string,
  input: IdeaInput
): Promise<Idea> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('ideas')
    .update({
      title: input.title.trim(),
      category: clean(input.category),
      description: clean(input.description),
      reference_text: clean(input.reference_text),
      reference_url: clean(input.reference_url),
      image_url: clean(input.image_url),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      status: input.status,
    })
    .eq('id', ideaId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) throw new Error(`Erro ao atualizar ideia: ${error.message}`)
  return data as Idea
}

export async function deleteIdea(userId: string, ideaId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('ideas')
    .delete()
    .eq('id', ideaId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir ideia: ${error.message}`)
}

export async function uploadIdeaImage(userId: string, file: File): Promise<string> {
  return uploadPublicAsset({
    bucket: 'idea-images',
    userId,
    file,
  })
}

// ============================================================================
// ROTEIROS
// ============================================================================

export async function listScripts(): Promise<Script[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('scripts')
    .select('*, brands(id, name), campaigns(id, name), ideas(id, title)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar roteiros: ${error.message}`)
  return (data ?? []) as Script[]
}

export async function createScript(
  userId: string,
  input: ScriptInput
): Promise<Script> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('scripts')
    .insert({
      user_id: userId,
      idea_id: clean(input.idea_id),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      title: input.title.trim(),
      hook: clean(input.hook),
      body: clean(input.body),
      product_benefits: clean(input.product_benefits),
      cta: clean(input.cta),
      caption: clean(input.caption),
      hashtags: clean(input.hashtags),
      notes: clean(input.notes),
      status: input.status,
    })
    .select('*, brands(id, name), campaigns(id, name), ideas(id, title)')
    .single()

  if (error) throw new Error(`Erro ao salvar roteiro: ${error.message}`)

  // Se o roteiro veio de uma ideia, atualiza o status da ideia para "Convertida em roteiro"
  if (input.idea_id) {
    await supabase
      .from('ideas')
      .update({ status: 'converted_to_script' })
      .eq('id', input.idea_id)
      .eq('user_id', userId)
  }

  return data as Script
}

export async function updateScript(
  userId: string,
  scriptId: string,
  input: ScriptInput
): Promise<Script> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('scripts')
    .update({
      idea_id: clean(input.idea_id),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      title: input.title.trim(),
      hook: clean(input.hook),
      body: clean(input.body),
      product_benefits: clean(input.product_benefits),
      cta: clean(input.cta),
      caption: clean(input.caption),
      hashtags: clean(input.hashtags),
      notes: clean(input.notes),
      status: input.status,
    })
    .eq('id', scriptId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name), ideas(id, title)')
    .single()

  if (error) throw new Error(`Erro ao atualizar roteiro: ${error.message}`)
  return data as Script
}

export async function deleteScript(userId: string, scriptId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('scripts')
    .delete()
    .eq('id', scriptId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir roteiro: ${error.message}`)
}
