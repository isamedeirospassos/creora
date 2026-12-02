import { getSupabase, uploadPublicAsset } from '@/lib/supabase'
import type { NotificationPreferences, Profile } from '@/types/database'

const DEFAULT_PREFERENCES: NotificationPreferences = {
  upcoming_recordings: true,
  upcoming_deliveries: true,
  overdue_payments: true,
  products_without_recording: true,
  expiring_contracts: true,
  pending_approvals: true,
}

export async function fetchOrCreateProfile(params: {
  userId: string
  email: string
  fallbackName?: string
  fallbackAvatarUrl?: string
}): Promise<Profile> {
  const supabase = getSupabase()

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', params.userId)
    .maybeSingle()

  if (error) {
    throw new Error(`Erro ao carregar perfil: ${error.message}`)
  }

  if (data) {
    // Sincroniza foto/nome vindos do Google OAuth caso o perfil esteja em branco
    const needsSync =
      (!data.avatar_url && params.fallbackAvatarUrl) ||
      (!data.full_name && params.fallbackName)

    if (needsSync) {
      const { data: synced } = await supabase
        .from('profiles')
        .update({
          full_name: data.full_name || params.fallbackName || '',
          avatar_url: data.avatar_url || params.fallbackAvatarUrl || null,
        })
        .eq('id', params.userId)
        .select('*')
        .single()

      if (synced) {
        return {
          ...synced,
          notification_preferences: {
            ...DEFAULT_PREFERENCES,
            ...(synced.notification_preferences ?? {}),
          },
        } as Profile
      }
    }

    return {
      ...data,
      notification_preferences: {
        ...DEFAULT_PREFERENCES,
        ...(data.notification_preferences ?? {}),
      },
    } as Profile
  }

  // Caso o perfil ainda não exista (ex: usuária criada antes da migration), cria com segurança
  const newProfilePayload = {
    id: params.userId,
    email: params.email,
    full_name: params.fallbackName || params.email.split('@')[0] || 'Criadora',
    avatar_url: params.fallbackAvatarUrl || null,
    notification_preferences: DEFAULT_PREFERENCES,
    onboarding_completed: false,
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .upsert(newProfilePayload, { onConflict: 'id' })
    .select('*')
    .single()

  if (insertError) {
    throw new Error(`Erro ao inicializar perfil: ${insertError.message}`)
  }

  return created as Profile
}

export async function updateProfileData(
  userId: string,
  updates: Partial<
    Pick<
      Profile,
      'full_name' | 'avatar_url' | 'notification_preferences' | 'onboarding_completed'
    >
  >
): Promise<Profile> {
  const supabase = getSupabase()

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .single()

  if (error) {
    throw new Error(`Não foi possível atualizar o perfil: ${error.message}`)
  }

  return data as Profile
}

export async function uploadProfileAvatar(userId: string, file: File): Promise<string> {
  return uploadPublicAsset({
    bucket: 'avatars',
    userId,
    file,
  })
}
