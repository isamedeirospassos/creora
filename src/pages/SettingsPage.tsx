import { zodResolver } from '@hookform/resolvers/zod'
import {
  Bell,
  Calendar,
  Camera,
  Lock,
  LogOut,
  Mail,
  Trash2,
  User as UserIcon,
} from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate, getInitials } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import { updateProfileData, uploadProfileAvatar } from '@/services/profileService'
import type { NotificationPreferences } from '@/types/database'

const profileSchema = z.object({
  full_name: z
    .string()
    .min(2, 'Informe seu nome com pelo menos 2 caracteres.')
    .max(80, 'Máximo de 80 caracteres.'),
})

type ProfileFormValues = z.infer<typeof profileSchema>

const passwordSchema = z
  .object({
    password: z.string().min(6, 'A nova senha deve ter no mínimo 6 caracteres.'),
    confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não coincidem.',
  })

type PasswordFormValues = z.infer<typeof passwordSchema>

const PREFERENCE_ITEMS: Array<{
  key: keyof NotificationPreferences
  title: string
  description: string
}> = [
  {
    key: 'upcoming_recordings',
    title: 'Gravações próximas',
    description: 'Avisos sobre gravações agendadas para hoje ou para o dia seguinte.',
  },
  {
    key: 'upcoming_deliveries',
    title: 'Entregas próximas do prazo',
    description: 'Alertas quando entregáveis vencem nos próximos 2 dias ou atrasam.',
  },
  {
    key: 'overdue_payments',
    title: 'Pagamentos atrasados',
    description: 'Notificações sobre parcelas ou campanhas com recebimento vencido.',
  },
  {
    key: 'products_without_recording',
    title: 'Produtos recebidos sem gravação',
    description: 'Lembrete quando um produto chega, mas ainda não há gravação agendada.',
  },
  {
    key: 'expiring_contracts',
    title: 'Contratos e direitos de imagem',
    description: 'Avisos prévios sobre vencimento contratual e término de uso de imagem.',
  },
  {
    key: 'pending_approvals',
    title: 'Aprovações pendentes',
    description: 'Acompanhamento de conteúdos enviados aguardando retorno da marca.',
  },
]

export function SettingsPage() {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = React.useState(false)
  const [isSavingPrefs, setIsSavingPrefs] = React.useState(false)
  const [prefs, setPrefs] = React.useState<NotificationPreferences>(
    profile?.notification_preferences ?? {
      upcoming_recordings: true,
      upcoming_deliveries: true,
      overdue_payments: true,
      products_without_recording: true,
      expiring_contracts: true,
      pending_approvals: true,
    }
  )

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile?.full_name ?? '',
    },
  })

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  React.useEffect(() => {
    if (profile) {
      profileForm.reset({ full_name: profile.full_name })
      setPrefs(profile.notification_preferences)
    }
  }, [profile, profileForm])

  const handleSaveProfile = async (values: ProfileFormValues) => {
    if (!user) return
    try {
      await updateProfileData(user.id, {
        full_name: values.full_name.trim(),
      })
      await refreshProfile()
      toast.success('Perfil atualizado com sucesso!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar perfil.')
    }
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return

    if (file.size > 5 * 1024 * 1024) {
      toast.error('A foto deve ter no máximo 5 MB.')
      return
    }

    setIsUploadingAvatar(true)
    try {
      const publicUrl = await uploadProfileAvatar(user.id, file)
      await updateProfileData(user.id, { avatar_url: publicUrl })
      await refreshProfile()
      toast.success('Foto de perfil atualizada!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao enviar foto de perfil.'
      )
    } finally {
      setIsUploadingAvatar(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleRemoveAvatar = async () => {
    if (!user) return
    setIsUploadingAvatar(true)
    try {
      await updateProfileData(user.id, { avatar_url: null })
      await refreshProfile()
      toast.success('Foto de perfil removida.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover foto.')
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleTogglePreference = async (key: keyof NotificationPreferences) => {
    if (!user) return
    const nextPrefs = { ...prefs, [key]: !prefs[key] }
    setPrefs(nextPrefs)
    setIsSavingPrefs(true)
    try {
      await updateProfileData(user.id, { notification_preferences: nextPrefs })
      await refreshProfile()
      toast.success('Preferência de notificação salva.')
    } catch (err) {
      setPrefs(prefs)
      toast.error(
        err instanceof Error ? err.message : 'Erro ao atualizar preferências.'
      )
    } finally {
      setIsSavingPrefs(false)
    }
  }

  const handleUpdatePassword = async (values: PasswordFormValues) => {
    try {
      const supabase = getSupabase()
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      })
      if (error) {
        toast.error(error.message)
        return
      }
      passwordForm.reset()
      toast.success('Senha atualizada com segurança!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar senha.')
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Perfil Pessoal */}
      <Card>
        <CardHeader>
          <CardTitle>Perfil pessoal</CardTitle>
          <CardDescription>
            Suas informações profissionais de criadora na plataforma CREORA.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Foto de perfil */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-creora-border bg-creora-lilac-light flex items-center justify-center text-xl font-heading font-semibold text-creora-purple">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(profile?.full_name || user?.email)
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Alterar foto
                </Button>

                {profile?.avatar_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isUploadingAvatar}
                    onClick={handleRemoveAvatar}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover
                  </Button>
                )}
              </div>
              <p className="text-xs text-creora-muted">
                Formatos JPG, PNG ou WebP até 5 MB.
              </p>
            </div>
          </div>

          <form
            onSubmit={profileForm.handleSubmit(handleSaveProfile)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <Input
                label="Nome da criadora"
                placeholder="Como você deseja ser chamada"
                leftIcon={<UserIcon className="h-4 w-4" />}
                error={profileForm.formState.errors.full_name?.message}
                {...profileForm.register('full_name')}
              />
            </div>

            <Input
              label="E-mail da conta"
              value={profile?.email || user?.email || ''}
              disabled
              leftIcon={<Mail className="h-4 w-4" />}
              hint="E-mail autenticado vinculado à sua conta."
            />

            <Input
              label="Data de cadastro"
              value={formatDate(profile?.created_at || user?.created_at)}
              disabled
              leftIcon={<Calendar className="h-4 w-4" />}
              hint="Exibido no fuso America/Sao_Paulo."
            />

            <div className="sm:col-span-2 flex justify-end pt-2">
              <Button
                type="submit"
                isLoading={profileForm.formState.isSubmitting}
              >
                Salvar alterações
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Preferências de Notificação */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-creora-purple" />
            <CardTitle>Preferências de notificação</CardTitle>
          </div>
          <CardDescription>
            Escolha quais alertas inteligentes você deseja acompanhar no painel e no sino de notificações.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-creora-border">
          {PREFERENCE_ITEMS.map((item) => {
            const enabled = prefs[item.key]
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-creora-text">
                    {item.title}
                  </p>
                  <p className="text-xs text-creora-muted">{item.description}</p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  disabled={isSavingPrefs}
                  onClick={() => handleTogglePreference(item.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-creora-purple/30 ${
                    enabled ? 'bg-creora-purple' : 'bg-[#DCD5E4]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Segurança e Sessão */}
      <Card>
        <CardHeader>
          <CardTitle>Segurança e acesso</CardTitle>
          <CardDescription>
            Atualize sua senha de acesso ou encerre sua sessão atual neste dispositivo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form
            onSubmit={passwordForm.handleSubmit(handleUpdatePassword)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <Input
              label="Nova senha"
              type="password"
              placeholder="Mínimo de 6 caracteres"
              leftIcon={<Lock className="h-4 w-4" />}
              error={passwordForm.formState.errors.password?.message}
              {...passwordForm.register('password')}
            />
            <Input
              label="Confirmar nova senha"
              type="password"
              placeholder="Repita a nova senha"
              leftIcon={<Lock className="h-4 w-4" />}
              error={passwordForm.formState.errors.confirmPassword?.message}
              {...passwordForm.register('confirmPassword')}
            />
            <div className="sm:col-span-2 flex justify-end">
              <Button
                type="submit"
                variant="outline"
                isLoading={passwordForm.formState.isSubmitting}
              >
                Atualizar senha
              </Button>
            </div>
          </form>

          <div className="flex flex-col gap-3 border-t border-creora-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-creora-text">Encerrar sessão</p>
              <p className="text-xs text-creora-muted">
                Desconecta sua conta com segurança neste navegador.
              </p>
            </div>
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                await signOut()
                toast.success('Sessão encerrada com sucesso.')
              }}
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
