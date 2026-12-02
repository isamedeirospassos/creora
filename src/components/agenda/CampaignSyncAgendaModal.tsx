import { CalendarPlus, CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Card'
import { Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/formatters'
import {
  getCampaignSuggestedEvents,
  type SuggestedCampaignEvent,
  syncSuggestedEventsToAgenda,
} from '@/services/agendaService'
import {
  type Campaign,
  type Deliverable,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_TONE,
  REMINDER_OPTIONS,
} from '@/types/database'

interface CampaignSyncAgendaModalProps {
  open: boolean
  onClose: () => void
  campaign: Campaign
  deliverables: Deliverable[]
  onSynced?: (createdCount: number) => void
}

export function CampaignSyncAgendaModal({
  open,
  onClose,
  campaign,
  deliverables,
  onSynced,
}: CampaignSyncAgendaModalProps) {
  const { user } = useAuth()
  const [suggestions, setSuggestions] = React.useState<SuggestedCampaignEvent[]>([])
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set())
  const [reminderMinutes, setReminderMinutes] = React.useState<string>('60')
  const [isLoading, setIsLoading] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    let active = true
    setIsLoading(true)
    getCampaignSuggestedEvents(campaign, deliverables)
      .then((list) => {
        if (!active) return
        setSuggestions(list)
        setSelectedKeys(
          new Set(list.filter((s) => !s.alreadyScheduled).map((s) => s.sourceKey))
        )
      })
      .catch((err) => {
        toast.error(
          err instanceof Error ? err.message : 'Erro ao analisar datas da campanha.'
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [open, campaign, deliverables])

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const pendingToAdd = suggestions.filter(
    (s) => !s.alreadyScheduled && selectedKeys.has(s.sourceKey)
  )

  const handleConfirm = async () => {
    if (!user || pendingToAdd.length === 0) return
    setIsSaving(true)
    try {
      const created = await syncSuggestedEventsToAgenda({
        userId: user.id,
        campaign,
        items: pendingToAdd,
        reminderMinutes: reminderMinutes === '' ? null : Number(reminderMinutes),
      })
      if (created > 0) {
        toast.success(
          created === 1
            ? '1 compromisso adicionado à sua agenda!'
            : `${created} compromissos adicionados à sua agenda!`
        )
      } else {
        toast.info('Todos os eventos selecionados já estavam na agenda.')
      }
      onSynced?.(created)
      onClose()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao criar eventos na agenda.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar datas para a Agenda"
      description="Selecione quais datas de gravação, edição, envio ou entrega você deseja agendar. Eventos já criados não são duplicados."
      maxWidthClassName="max-w-xl"
    >
      {isLoading ? (
        <div className="flex items-center justify-center gap-2.5 py-10">
          <Spinner className="h-5 w-5" />
          <span className="text-sm text-creora-muted">
            Verificando datas e eventos existentes...
          </span>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="space-y-4 py-4 text-center">
          <p className="text-sm text-creora-muted">
            Esta campanha ainda não possui prazo final ou datas cadastradas nos entregáveis.
          </p>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {suggestions.map((item) => {
              const checked = selectedKeys.has(item.sourceKey)
              return (
                <label
                  key={item.sourceKey}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
                    item.alreadyScheduled
                      ? 'border-creora-border bg-creora-bg/50 opacity-75'
                      : checked
                        ? 'border-creora-purple/40 bg-creora-lilac-light/25 cursor-pointer'
                        : 'border-creora-border bg-white hover:bg-creora-bg/40 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {item.alreadyScheduled ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success-text" />
                    ) : (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKey(item.sourceKey)}
                        className="mt-0.5 h-4 w-4 rounded border-creora-border text-creora-purple focus:ring-creora-purple"
                      />
                    )}
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-creora-text">
                        {item.title}
                      </p>
                      <p className="text-xs text-creora-muted">
                        {item.originLabel} • {formatDate(item.eventDate)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={EVENT_TYPE_TONE[item.eventType]}>
                      {EVENT_TYPE_LABELS[item.eventType]}
                    </Badge>
                    {item.alreadyScheduled && (
                      <span className="text-[11px] font-medium text-status-success-text">
                        Já na agenda
                      </span>
                    )}
                  </div>
                </label>
              )
            })}
          </div>

          {suggestions.some((s) => !s.alreadyScheduled) && (
            <Select
              label="Lembrete padrão para os novos eventos"
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(e.target.value)}
              options={REMINDER_OPTIONS}
            />
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={pendingToAdd.length === 0}
              isLoading={isSaving}
              onClick={() => void handleConfirm()}
            >
              <CalendarPlus className="h-4 w-4" />
              Agendar ({pendingToAdd.length})
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
