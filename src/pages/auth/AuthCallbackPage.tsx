import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FullScreenLoader } from '@/components/ui/Spinner'
import { getSupabase } from '@/lib/supabase'

export function AuthCallbackPage() {
  const navigate = useNavigate()

  React.useEffect(() => {
    const supabase = getSupabase()
    let handled = false

    // Verifica se o provedor OAuth retornou erro na URL
    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(
      window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash
    )

    const errorDescription =
      searchParams.get('error_description') || hashParams.get('error_description')
    const errorCode = searchParams.get('error') || hashParams.get('error')

    if (errorDescription || errorCode) {
      toast.error(
        decodeURIComponent(
          errorDescription || 'Não foi possível concluir a autenticação com o Google.'
        )
      )
      navigate('/login', { replace: true })
      return
    }

    const finalize = (hasSession: boolean) => {
      if (handled) return
      handled = true
      if (hasSession) {
        toast.success('Conta conectada com sucesso!')
        navigate('/', { replace: true })
      } else {
        navigate('/login', { replace: true })
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) finalize(true)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finalize(true)
    })

    const fallbackTimer = setTimeout(() => {
      void supabase.auth.getSession().then(({ data: { session } }) => {
        finalize(Boolean(session))
      })
    }, 3500)

    return () => {
      subscription.unsubscribe()
      clearTimeout(fallbackTimer)
    }
  }, [navigate])

  return <FullScreenLoader label="Autenticando sua conta Google..." />
}
