import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { AuthSplitLayout } from '@/components/layout/AuthSplitLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { getSupabase } from '@/lib/supabase'

const forgotSchema = z.object({
  email: z
    .string()
    .min(1, 'Informe seu e-mail.')
    .email('Digite um endereço de e-mail válido.'),
})

type ForgotFormValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: ForgotFormValues) => {
    try {
      const supabase = getSupabase()
      const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}redefinir-senha`
      const { error } = await supabase.auth.resetPasswordForEmail(
        values.email.trim(),
        { redirectTo }
      )

      if (error) {
        toast.error(error.message)
        return
      }

      setSentTo(values.email.trim())
      toast.success('Instruções enviadas para o seu e-mail.')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao solicitar recuperação.'
      )
    }
  }

  return (
    <AuthSplitLayout
      title="Recuperar acesso"
      subtitle="Enviaremos um link seguro para você redefinir sua senha."
    >
      {sentTo ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-status-success-bg text-status-success-text">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-heading text-base font-semibold text-creora-text">
              Verifique sua caixa de entrada
            </h3>
            <p className="text-xs leading-relaxed text-creora-muted">
              Enviamos o link de redefinição para{' '}
              <strong className="text-creora-text">{sentTo}</strong>. Caso não
              encontre, confira também a pasta de spam.
            </p>
          </div>
          <Link to="/login" className="block">
            <Button variant="outline" className="w-full">
              <ArrowLeft className="h-4 w-4" />
              Voltar para o login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="E-mail cadastrado"
            type="email"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            isLoading={isSubmitting}
          >
            Enviar link de recuperação
          </Button>

          <Link
            to="/login"
            className="flex items-center justify-center gap-1.5 pt-2 text-xs font-medium text-creora-muted hover:text-creora-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para o login
          </Link>
        </form>
      )}
    </AuthSplitLayout>
  )
}
