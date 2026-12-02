import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail, User } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { AuthDivider, GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { AuthSplitLayout } from '@/components/layout/AuthSplitLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { getSupabase } from '@/lib/supabase'

const registerSchema = z
  .object({
    fullName: z
      .string()
      .min(2, 'Informe seu nome ou nome artístico (mínimo 2 caracteres).'),
    email: z
      .string()
      .min(1, 'Informe seu e-mail.')
      .email('Digite um endereço de e-mail válido.'),
    password: z
      .string()
      .min(6, 'A senha deve conter no mínimo 6 caracteres.'),
    confirmPassword: z.string().min(1, 'Confirme sua senha.'),
  })
  .refine((vals) => vals.password === vals.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não coincidem.',
  })

type RegisterFormValues = z.infer<typeof registerSchema>

export function RegisterPage() {
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const supabase = getSupabase()
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          data: {
            full_name: values.fullName.trim(),
          },
        },
      })

      if (error) {
        if (error.message.toLowerCase().includes('already registered')) {
          toast.error('Este e-mail já está cadastrado. Tente entrar na sua conta.')
        } else {
          toast.error(error.message)
        }
        return
      }

      if (data.session) {
        toast.success('Conta criada com sucesso! Bem-vinda à CREORA.')
        navigate('/', { replace: true })
      } else {
        toast.success(
          'Cadastro realizado! Verifique seu e-mail para confirmar o acesso antes de entrar.'
        )
        navigate('/login', { replace: true })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar conta.')
    }
  }

  return (
    <AuthSplitLayout
      title="Criar sua conta"
      subtitle="Comece a profissionalizar a gestão das suas parcerias UGC."
    >
      <div className="space-y-4">
        <GoogleAuthButton
          label="Criar conta com o Google"
          disabled={isSubmitting}
        />

        <AuthDivider text="ou cadastre-se com e-mail" />

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Nome da criadora"
          type="text"
          autoComplete="name"
          placeholder="Ex: Marina Costa"
          leftIcon={<User className="h-4 w-4" />}
          error={errors.fullName?.message}
          {...register('fullName')}
        />

        <Input
          label="E-mail profissional"
          type="email"
          autoComplete="email"
          placeholder="voce@exemplo.com"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          label="Senha"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo de 6 caracteres"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.password?.message}
          {...register('password')}
        />

        <Input
          label="Confirmar senha"
          type="password"
          autoComplete="new-password"
          placeholder="Repita sua senha"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          Criar conta na CREORA
        </Button>

          <p className="pt-2 text-center text-xs text-creora-muted">
            Já possui cadastro?{' '}
            <Link
              to="/login"
              className="font-medium text-creora-purple hover:underline"
            >
              Entrar agora
            </Link>
          </p>
          <p className="text-center text-xs text-creora-muted">
            7 dias grátis no Creator Pro ao criar sua conta.{' '}
            <Link
              to="/planos"
              className="font-medium text-creora-purple hover:underline"
            >
              Comparar planos
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  )
}
