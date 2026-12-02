import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { rescheduleCalendarEvent } from '@/services/agendaService'
import type { CalendarEvent } from '@/types/database'

const rescheduleSchema = z
  .object({
    event_date: z.string().min(1, 'Informe a nova data.'),
    start_time: z.string().optional(),
    end_time: z.string().optional(),
  })
  .refine(
    (v) => !v.start_time || !v.end_time || v.end_time >= v.start_time,
    {
      path: ['end_time'],
      message: 'O término deve ser após o início.',
    }
  )

type RescheduleFormValues = z.infer<typeof rescheduleSchema>

interface RescheduleModalProps {
  event: CalendarEvent | null
  onClose: () => void
  onRescheduled: (updated: CalendarEvent) => void
}

export function RescheduleModal({
  event,
  onClose,
  onRescheduled,
}: RescheduleModalProps) {
  const { user } = useAuth()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RescheduleFormValues>({
    resolver: zodResolver(rescheduleSchema),
    defaultValues: { event_date: '', start_time: '', end_time: '' },
  })

  React.useEffect(() => {
    if (!event) return
    reset({
      event_date: event.event_date,
      start_time: event.start_time ? event.start_time.slice(0, 5) : '',
      end_time: event.end_time ? event.end_time.slice(0, 5) : '',
    })
  }, [event, reset])

  const onSubmit = async (values: RescheduleFormValues) => {
    if (!user || !event) return
    try {
      const updated = await rescheduleCalendarEvent(user.id, event.id, {
        event_date: values.event_date,
        start_time: values.start_time || null,
        end_time: values.end_time || null,
      })
      toast.success('Compromisso reagendado com sucesso!')
      onRescheduled(updated)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao reagendar.')
    }
  }

  return (
    <Modal
      open={Boolean(event)}
      onClose={onClose}
      title="Reagendar compromisso"
      description={event ? event.title : undefined}
      maxWidthClassName="max-w-md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Nova data *"
          type="date"
          error={errors.event_date?.message}
          {...register('event_date')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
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
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            Confirmar nova data
          </Button>
        </div>
      </form>
    </Modal>
  )
}
