import type { Session, User } from '@supabase/supabase-js'
import * as React from 'react'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'
import { fetchOrCreateProfile, updateProfileData } from '@/services/profileService'
import type { Profile } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  isLoading: boolean
  refreshProfile: () => Promise<void>
  completeOnboarding: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null)
  const [user, setUser] = React.useState<User | null>(null)
  const [profile, setProfile] = React.useState<Profile | null>(null)
  const [isLoading, setIsLoading] = React.useState(isSupabaseConfigured)

  const loadProfileForUser = React.useCallback(async (authUser: User) => {
    try {
      const meta = authUser.user_metadata ?? {}
      const fallbackName =
        (meta.full_name as string | undefined) ||
        (meta.name as string | undefined)
      const fallbackAvatarUrl =
        (meta.avatar_url as string | undefined) ||
        (meta.picture as string | undefined)

      const userProfile = await fetchOrCreateProfile({
        userId: authUser.id,
        email: authUser.email ?? '',
        fallbackName,
        fallbackAvatarUrl,
      })
      setProfile(userProfile)
    } catch (err) {
      console.error('Falha ao carregar perfil da usuária:', err)
    }
  }, [])

  React.useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false)
      return
    }

    const supabase = getSupabase()
    let mounted = true

    supabase.auth
      .getSession()
      .then(async ({ data: { session: initialSession } }) => {
        if (!mounted) return
        setSession(initialSession)
        const currentUser = initialSession?.user ?? null
        setUser(currentUser)
        if (currentUser) {
          await loadProfileForUser(currentUser)
        }
        if (mounted) setIsLoading(false)
      })
      .catch(() => {
        if (mounted) setIsLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      const nextUser = nextSession?.user ?? null
      setUser(nextUser)

      if (nextUser) {
        void loadProfileForUser(nextUser)
      } else {
        setProfile(null)
      }
      setIsLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadProfileForUser])

  const refreshProfile = React.useCallback(async () => {
    if (!user) return
    await loadProfileForUser(user)
  }, [user, loadProfileForUser])

  const completeOnboarding = React.useCallback(async () => {
    if (!user) return
    const updated = await updateProfileData(user.id, { onboarding_completed: true })
    setProfile(updated)
  }, [user])

  const signOut = React.useCallback(async () => {
    if (!isSupabaseConfigured) return
    const supabase = getSupabase()
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        isLoading,
        refreshProfile,
        completeOnboarding,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider.')
  }
  return ctx
}
