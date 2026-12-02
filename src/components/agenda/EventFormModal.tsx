import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { getSaoPauloTodayISO } from '@/lib/formatters'
import { createCalendarEvent, updateCalendarEvent } from '@/services/agendaService'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import {
  type Brand,
  type CalendarEvent,
  type CalendarEventStatus,
  type CalendarEventType,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
  REMINDER_OPTIONS,
} from '@/types/database'

const eventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Informe o título do compromisso.')
      .max(120, 'Máximo de 120 caracteres.'),
    event_type: z.enum([
      'recording',
      'editing',
      'planning',
      'meeting',
      'product_receipt',
      'approval',
      'delivery',
      'publication',
      'personal',
    ]),
    brand_id: z.string().optional(),
    campaign_id: z.string().optional(),
    event_date: z.string().min(1, 'Selecione a data.'),
    start_time: z.string().optional(),
    end_time: z.string().optional(),
    location: z.string().max(160, 'Máximo de 160 caracteres.').optional(),
    reminder_minutes: z.string().optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']),
    description: z.string().max(3000, 'Máximo de 3000 caracteres.').optional(),
  })
  .refine(
    (v) => {
      if (!v.start_time || !v.end_time) return true
      return v.end_time >= v.start_time
    },
    {
      path: ['end_time'],
      message: 'O término deve ser após o horário de início.',
    }
  )

type EventFormValues = z.infer<typeof eventSchema>

const EVENT_TYPE_OPTIONS = (Object.keys(EVENT_TYPE_LABELS) as CalendarEventType[]).map(
  (k) => ({ value: k, label: EVENT_TYPE_LABELS[k] })
)

const EVENT_STATUS_OPTIONS = (
  Object.keys(EVENT_STATUS_LABELS) as CalendarEventStatus[]
).map((k) => ({ value: k, label: EVENT_STATUS_LABELS[k] }))

interface EventFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: CalendarEvent) => void
  eventToEdit?: CalendarEvent | null
  defaultDate?: string
  defaultBrandId?: string
  defaultCampaignId?: string
}

export function EventFormModal({
  open,
  onClose,
  onSaved,
  eventToEdit,
  defaultDate,
  defaultBrandId,
  defaultCampaignId,
}: EventFormModalProps) {
  const { user } = useAuth()
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: '',
      event_type: 'recording',
      brand_id: '',
      campaign_id: '',
      event_date: getSaoPauloTodayISO(),
      start_time: '',
      end_time: '',
      location: '',
      reminder_minutes: '30',
      status: 'scheduled',
      description: '',
    },
  })

  const selectedBrandId = useWatch({ control, name: 'brand_id' })
  const selectedCampaignId = useWatch({ control, name: 'campaign_id' })

  React.useEffect(() => {
    if (!open) return
    let active = true
    Promise.all([listBrands(), listCampaigns()])
      .then(([b, c]) => {
        if (!active) return
        setBrands(b)
        setCampaigns(c)
      })
      .catch(() => {
        // segue sem listas caso ocorra falha transitória
      })
    return () => {
      active = false
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    if (eventToEdit) {
      reset({
        title: eventToEdit.title,
        event_type: eventToEdit.event_type,
        brand_id: eventToEdit.brand_id ?? '',
        campaign_id: eventToEdit.campaign_id ?? '',
        event_date: eventToEdit.event_date,
        start_time: eventToEdit.start_time ? eventToEdit.start_time.slice(0, 5) : '',
        end_time: eventToEdit.end_time ? eventToEdit.end_time.slice(0, 5) : '',
        location: eventToEdit.location ?? '',
        reminder_minutes:
          eventToEdit.reminder_minutes !== null &&
          eventToEdit.reminder_minutes !== undefined
            ? String(eventToEdit.reminder_minutes)
            : '',
        status: eventToEdit.status,
        description: eventToEdit.description ?? '',
      })
    } else {
      reset({
        title: '',
        event_type: 'recording',
        brand_id: defaultBrandId ?? '',
        campaign_id: defaultCampaignId ?? '',
        event_date: defaultDate ?? getSaoPauloTodayISO(),
        start_time: '',
        end_time: '',
        location: '',
        reminder_minutes: '30',
        status: 'scheduled',
        description: '',
      })
    }
  }, [open, eventToEdit, defaultDate, defaultBrandId, defaultCampaignId, reset])

  // Filtra campanhas pela marca selecionada, mas se uma campanha for escolhida sem marca, preenche a marca
  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  React.useEffect(() => {
    if (!selectedCampaignId || selectedBrandId) return
    const match = campaigns.find((c) => c.id === selectedCampaignId)
    if (match) {
      setValue('brand_id', match.brand_id)
    }
  }, [selectedCampaignId, selectedBrandId, campaigns, setValue])

  const onSubmit = async (values: EventFormValues) => {
    if (!user) return
    try {
      const reminder =
        values.reminder_minutes !== undefined && values.reminder_minutes !== ''
          ? Number(values.reminder_minutes)
          : null

      const payload = {
        title: values.title,
        event_type: values.event_type,
        brand_id: values.brand_id || null,
        campaign_id: values.campaign_id || null,
        event_date: values.event_date,
        start_time: values.start_time || null,
        end_time: values.end_time || null,
        location: values.location,
        reminder_minutes: reminder,
        status: values.status,
        description: values.description,
      }

      const saved = eventToEdit
        ? await updateCalendarEvent(user.id, eventToEdit.id, payload)
        : await createCalendarEvent(user.id, payload)

      toast.success(
        eventToEdit ? 'Compromisso atualizado!' : 'Compromisso adicionado à agenda!'
      )
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar compromisso.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={eventToEdit ? 'Editar compromisso' : 'Novo compromisso na agenda'}
      description="Organize gravações, edições, reuniões, recebimentos e entregas no fuso America/Sao_Paulo."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Título *"
              placeholder="Ex: Gravar vídeo unboxing Glow Skincare"
              error={errors.title?.message}
              {...register('title')}
            />
          </div>

          <Select
            label="Tipo de atividade *"
            options={EVENT_TYPE_OPTIONS}
            error={errors.event_type?.message}
            {...register('event_type')}
          />

          <Select
            label="Status"
            options={EVENT_STATUS_OPTIONS}
            error={errors.status?.message}
            {...register('status')}
          />

          <Select
            label="Marca vinculada (opcional)"
            options={[
              { value: '', label: 'Sem marca vinculada' },
              ...brands.map((b) => ({ value: b.id, label: b.name })),
            ]}
            {...register('brand_id')}
            onChange={(e) => {
              setValue('brand_id', e.target.value)
              setValue('campaign_id', '')
            }}
          />

          <Select
            label="Campanha vinculada (opcional)"
            options={[
              {
                value: '',
                label:
                  availableCampaigns.length === 0
                    ? 'Nenhuma campanha disponível'
                    : 'Sem campanha vinculada',
              },
              ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
            {...register('campaign_id')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Data *"
            type="date"
            error={errors.event_date?.message}
            {...register('event_date')}
          />
          <Input
            label="Horário de início"
            type="time"
            error={errors.start_time?.message}
            {...register('start_time')}
          />
          <Input
            label="Horário de término"
            type="time"
            error={errors.end_time?.message}
            {...register('end_time')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Local / Link"
            placeholder="Ex: Estúdio em casa, Google Meet..."
            error={errors.location?.message}
            {...register('location')}
          />
          <Select
            label="Lembrete"
            options={REMINDER_OPTIONS}
            {...register('reminder_minutes')}
          />
        </div>

        <Textarea
          label="Descrição / Roteiro rápido"
          placeholder="Itens necessários, cenário, luz natural, pontos-chave do briefing..."
          error={errors.description?.message}
          {...register('description')}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {eventToEdit ? 'Salvar alterações' : 'Agendar compromisso'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
