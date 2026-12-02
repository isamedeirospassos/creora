import { Building2, Calendar, Sparkles, Wallet } from 'lucide-react'
import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'

export function OnboardingModal() {
  const { profile, completeOnboarding } = useAuth()
  const navigate = useNavigate()
  const [isSaving, setIsSaving] = React.useState(false)

  const shouldShow = Boolean(profile && !profile.onboarding_completed)

  const handleFinish = async (redirectPath?: string) => {
    setIsSaving(true)
    try {
      await completeOnboarding()
      if (redirectPath) {
        navigate(redirectPath)
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível concluir a introdução.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      open={shouldShow}
      onClose={() => void handleFinish()}
      title={`Bem-vinda à CREORA${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}!`}
      description="Seu estúdio digital para gerenciar marcas, campanhas, entregas e finanças UGC."
      maxWidthClassName="max-w-lg"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-creora-lilac/50 bg-creora-lilac-light/40 px-3.5 py-2.5 text-xs text-creora-purple">
          <span className="font-semibold">7 dias grátis de Creator Pro liberados</span>
          <span className="text-[11px] text-creora-text-secondary">
            Explore tudo sem compromisso
          </span>
        </div>

        <div className="grid gap-3">
          {[
            {
              icon: Building2,
              title: '1. Cadastre suas marcas parceiras',
              desc: 'Organize contatos, Instagram, status de negociação e histórico de cada marca.',
            },
            {
              icon: Calendar,
              title: '2. Estruture campanhas e gravações',
              desc: 'Acompanhe entregáveis, briefings, produtos recebidos e prazos de envio.',
            },
            {
              icon: Wallet,
              title: '3. Controle seu faturamento real',
              desc: 'Visualize valores recebidos, pendências e permutas separadamente.',
            },
          ].map((step) => (
            <div
              key={step.title}
              className="flex items-start gap-3.5 rounded-xl border border-creora-border bg-creora-bg/70 p-3.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                <step.icon className="h-4 w-4" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-creora-text">{step.title}</p>
                <p className="text-xs leading-relaxed text-creora-muted">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end pt-1">
          <Button
            type="button"
            variant="outline"
            isLoading={isSaving}
            onClick={() => void handleFinish()}
          >
            Explorar o Dashboard
          </Button>
          <Button
            type="button"
            isLoading={isSaving}
            onClick={() => void handleFinish('/marcas?nova=1')}
          >
            <Sparkles className="h-4 w-4" />
            Cadastrar primeira marca
          </Button>
        </div>
      </div>
    </Modal>
  )
}
