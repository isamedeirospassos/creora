import { Check, Copy, ExternalLink } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import {
  getSupabase,
  isGoogleProviderEnabled,
  supabaseProjectUrl,
} from '@/lib/supabase'

interface GoogleAuthButtonProps {
  label?: string
  disabled?: boolean
}

export function GoogleAuthButton({
  label = 'Continuar com o Google',
  disabled = false,
}: GoogleAuthButtonProps) {
  const [isRedirecting, setIsRedirecting] = React.useState(false)
  const [setupModalOpen, setSetupModalOpen] = React.useState(false)
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)

  const supabaseCallbackUrl = `${supabaseProjectUrl}/auth/v1/callback`
  const appCallbackUrl = `${window.location.origin}${import.meta.env.BASE_URL}auth/callback`

  const copyValue = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleGoogleSignIn = async () => {
    setIsRedirecting(true)
    try {
      const enabled = await isGoogleProviderEnabled()
      if (!enabled) {
        setIsRedirecting(false)
        setSetupModalOpen(true)
        return
      }

      const supabase = getSupabase()
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: appCallbackUrl,
          queryParams: {
            prompt: 'select_account',
          },
        },
      })

      if (error) {
        toast.error(`Erro ao conectar com Google: ${error.message}`)
        setIsRedirecting(false)
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o login com o Google.'
      )
      setIsRedirecting(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full font-medium text-creora-text"
        isLoading={isRedirecting}
        disabled={disabled}
        onClick={() => void handleGoogleSignIn()}
      >
        {!isRedirecting && (
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
        )}
        <span>{label}</span>
      </Button>

      <Modal
        open={setupModalOpen}
        onClose={() => setSetupModalOpen(false)}
        title="Ative o provedor Google no seu Supabase"
        description="O código da CREORA já está pronto, mas o login com Google ainda está desligado no painel do seu projeto Supabase."
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4 text-xs sm:text-sm text-creora-text">
          <div className="space-y-2 rounded-xl border border-creora-border bg-creora-bg/70 p-3.5">
            <p className="font-semibold">
              1. No Google Cloud Console (Credentials → Create OAuth Client ID):
            </p>
            <p className="text-xs text-creora-muted">
              Escolha o tipo <strong>Web application</strong> e cole esta URL em{' '}
              <strong>Authorized redirect URIs</strong>:
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-creora-border bg-white px-3 py-2 font-mono text-[11px]">
              <span className="truncate">{supabaseCallbackUrl}</span>
              <button
                type="button"
                onClick={() => void copyValue('supa', supabaseCallbackUrl)}
                className="inline-flex shrink-0 items-center gap-1 text-creora-purple hover:underline font-sans font-medium cursor-pointer"
              >
                {copiedKey === 'supa' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </>
                )}
              </button>
            </div>
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-creora-purple hover:underline"
            >
              Abrir Google Cloud Console <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="space-y-2 rounded-xl border border-creora-border bg-creora-bg/70 p-3.5">
            <p className="font-semibold">
              2. No painel do Supabase (Authentication → Providers → Google):
            </p>
            <p className="text-xs text-creora-muted">
              Ative <strong>Enable Sign in with Google</strong>, cole o{' '}
              <strong>Client ID</strong> e o <strong>Client Secret</strong>, salve, e em{' '}
              <strong>URL Configuration → Redirect URLs</strong> adicione:
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-creora-border bg-white px-3 py-2 font-mono text-[11px]">
              <span className="truncate">{appCallbackUrl}</span>
              <button
                type="button"
                onClick={() => void copyValue('app', appCallbackUrl)}
                className="inline-flex shrink-0 items-center gap-1 text-creora-purple hover:underline font-sans font-medium cursor-pointer"
              >
                {copiedKey === 'app' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-xs text-creora-muted">
            Enquanto não configurar o Google, você também pode criar sua conta normalmente usando <strong>e-mail e senha</strong> logo abaixo.
          </p>

          <div className="flex justify-end pt-1">
            <Button type="button" onClick={() => setSetupModalOpen(false)}>
              Entendi
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

export function AuthDivider({ text = 'ou continue com e-mail' }: { text?: string }) {
  return (
    <div className="relative py-1">
      <div className="absolute inset-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-creora-border" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-white px-3 text-xs text-creora-muted">{text}</span>
      </div>
    </div>
  )
}
