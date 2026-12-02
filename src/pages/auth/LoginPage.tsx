import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { AuthDivider, GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { AuthSplitLayout } from '@/components/layout/AuthSplitLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { getSupabase } from '@/lib/supabase'

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Informe seu e-mail.')
    .email('Digite um endereço de e-mail válido.'),
  password: z
    .string()
    .min(6, 'A senha deve ter pelo menos 6 caracteres.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

function translateAuthError(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail através do link enviado para sua caixa de entrada antes de entrar.'
  }
  return message
}

export function LoginPage() {
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async (values: LoginFormValues) => {
    try {
      const supabase = getSupabase()
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      })

      if (error) {
        toast.error(translateAuthError(error.message))
        return
      }

      toast.success('Bem-vinda de volta à CREORA!')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro inesperado ao entrar.')
    }
  }

  return (
    <AuthSplitLayout
      title="Entrar na sua conta"
      subtitle="Acesse seu painel de marcas, campanhas e agenda UGC."
    >
      <div className="space-y-4">
        <GoogleAuthButton label="Entrar com o Google" disabled={isSubmitting} />

        <AuthDivider text="ou entre com seu e-mail" />

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="E-mail"
          type="email"
          autoComplete="email"
          placeholder="voce@exemplo.com"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="space-y-1">
          <Input
            label="Senha"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            leftIcon={<Lock className="h-4 w-4" />}
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="flex justify-end pt-0.5">
            <Link
              to="/recuperar-senha"
              className="text-xs font-medium text-creora-purple hover:underline"
            >
              Esqueceu sua senha?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          Entrar
        </Button>

          <p className="pt-2 text-center text-xs text-creora-muted">
            Ainda não tem conta?{' '}
            <Link
              to="/cadastro"
              className="font-medium text-creora-purple hover:underline"
            >
              Criar conta gratuitamente
            </Link>
          </p>
          <p className="text-center text-xs text-creora-muted">
            <Link
              to="/planos"
              className="font-medium text-creora-text-secondary hover:text-creora-purple hover:underline"
            >
              Ver planos e recursos da CREORA
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  )
}
