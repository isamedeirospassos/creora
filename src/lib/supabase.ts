import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

export const supabaseProjectUrl = rawUrl.replace(/\/$/, '')

export const isSupabaseConfigured =
  rawUrl.length > 0 &&
  rawAnonKey.length > 0 &&
  rawUrl.startsWith('http')

export async function isGoogleProviderEnabled(): Promise<boolean> {
  if (!isSupabaseConfigured) return false
  try {
    const res = await fetch(`${supabaseProjectUrl}/auth/v1/settings`, {
      headers: {
        apikey: rawAnonKey,
      },
    })
    if (!res.ok) return true // Em caso de dúvida de rede, permite tentar o redirect normal
    const json = (await res.json()) as { external?: { google?: boolean } }
    return json?.external?.google !== false
  } catch {
    return true
  }
}

let clientInstance: SupabaseClient | null = null

if (isSupabaseConfigured) {
  clientInstance = createClient(rawUrl, rawAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
}

export function getSupabase(): SupabaseClient {
  if (!clientInstance) {
    throw new Error(
      'Supabase ainda não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.'
    )
  }
  return clientInstance
}

export async function uploadPublicAsset(params: {
  bucket: 'avatars' | 'brand-logos' | 'product-photos' | 'idea-images'
  userId: string
  file: File
}): Promise<string> {
  const supabase = getSupabase()
  const ext = params.file.name.split('.').pop()?.toLowerCase() || 'png'
  const safeName = `${crypto.randomUUID()}.${ext}`
  const filePath = `${params.userId}/${safeName}`

  const { error: uploadError } = await supabase.storage
    .from(params.bucket)
    .upload(filePath, params.file, {
      cacheControl: '3600',
      upsert: false,
    })

  if (uploadError) {
    throw new Error(`Não foi possível enviar a imagem: ${uploadError.message}`)
  }

  const { data } = supabase.storage.from(params.bucket).getPublicUrl(filePath)
  return data.publicUrl
}

export async function uploadPrivateDocument(params: {
  userId: string
  file: File
}): Promise<{ filePath: string }> {
  const supabase = getSupabase()
  const cleanName = params.file.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
  const filePath = `${params.userId}/${crypto.randomUUID()}-${cleanName}`

  const { error } = await supabase.storage
    .from('documents')
    .upload(filePath, params.file, {
      cacheControl: '3600',
      upsert: false,
    })

  if (error) {
    throw new Error(`Não foi possível enviar o arquivo: ${error.message}`)
  }

  return { filePath }
}

export async function createPrivateDocumentSignedUrl(
  filePath: string,
  expiresInSeconds = 300
): Promise<string> {
  const supabase = getSupabase()
  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(filePath, expiresInSeconds)

  if (error || !data?.signedUrl) {
    throw new Error(
      `Não foi possível gerar o link seguro do arquivo: ${error?.message ?? 'erro desconhecido'}`
    )
  }

  return data.signedUrl
}

export async function removePrivateDocument(filePath: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase.storage.from('documents').remove([filePath])
  if (error) {
    throw new Error(`Erro ao remover arquivo do Storage: ${error.message}`)
  }
}
