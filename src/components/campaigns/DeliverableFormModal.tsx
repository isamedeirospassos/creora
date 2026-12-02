import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { parsePlanBackendError } from '@/lib/planRules'
import { createDeliverable, updateDeliverable } from '@/services/campaignService'
import {
  DELIVERABLE_STATUS_LABELS,
  type Deliverable,
  type DeliverableStatus,
} from '@/types/database'

const FORMAT_SUGGESTIONS = [
  'Vídeo TikTok',
  'Reels Instagram',
  'Stories Instagram',
  'YouTube Shorts',
  'Vídeo demonstrativo',
  'Fotos',
]

const deliverableSchema = z.object({
  format: z.string().trim().min(2, 'Informe o formato (ex: Vídeo TikTok).').max(80),
  quantity: z
    .string()
    .refine((v) => /^\d+$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= 999, 'Informe uma quantidade de 1 a 999.'),
  title: z.string().max(120).optional(),
  status: z.enum([
    'pending',
    'recording',
    'editing',
    'sent_for_approval',
    'awaiting_adjustments',
    'approved',
    'published',
  ]),
  recording_date: z.string().optional(),
  editing_date: z.string().optional(),
  submission_date: z.string().optional(),
  publish_date: z.string().optional(),
  content_url: z
    .string()
    .optional()
    .refine((v) => {
      if (!v || !v.trim()) return true
      try {
        new URL(v.trim().startsWith('http') ? v.trim() : `https://${v.trim()}`)
        return true
      } catch {
        return false
      }
    }, 'Informe um link válido.'),
  brand_feedback: z.string().max(3000).optional(),
})

type DeliverableFormValues = z.infer<typeof deliverableSchema>

const EMPTY: DeliverableFormValues = {
  format: '',
  quantity: '1',
  title: '',
  status: 'pending',
  recording_date: '',
  editing_date: '',
  submission_date: '',
  publish_date: '',
  content_url: '',
  brand_feedback: '',
}

interface DeliverableFormModalProps {
  open: boolean
  onClose: () => void
  campaignId: string
  deliverableToEdit?: Deliverable | null
  onSaved: (saved: Deliverable) => void
}

export function DeliverableFormModal({
  open,
  onClose,
  campaignId,
  deliverableToEdit,
  onSaved,
}: DeliverableFormModalProps) {
  const { user } = useAuth()
  const { effectiveSlug, openUpgradeModal } = useSubscription()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeliverableFormValues>({
    resolver: zodResolver(deliverableSchema),
    defaultValues: EMPTY,
  })

  React.useEffect(() => {
    if (!open) return
    if (deliverableToEdit) {
      reset({
        format: deliverableToEdit.format,
        quantity: String(deliverableToEdit.quantity),
        title: deliverableToEdit.title,
        status: deliverableToEdit.status,
        recording_date: deliverableToEdit.recording_date ?? '',
        editing_date: deliverableToEdit.editing_date ?? '',
        submission_date: deliverableToEdit.submission_date ?? '',
        publish_date: deliverableToEdit.publish_date ?? '',
        content_url: deliverableToEdit.content_url ?? '',
        brand_feedback: deliverableToEdit.brand_feedback ?? '',
      })
    } else {
      reset(EMPTY)
    }
  }, [open, deliverableToEdit, reset])

  const onSubmit = async (values: DeliverableFormValues) => {
    if (!user) return
    try {
      const url = values.content_url?.trim()
      const input = {
        title: values.title ?? '',
        format: values.format,
        quantity: Number(values.quantity),
        recording_date: values.recording_date || null,
        editing_date: values.editing_date || null,
        submission_date: values.submission_date || null,
        publish_date: values.publish_date || null,
        status: values.status as DeliverableStatus,
        content_url: url ? (url.startsWith('http') ? url : `https://${url}`) : null,
        brand_feedback: values.brand_feedback,
      }
      const saved = deliverableToEdit
        ? await updateDeliverable(user.id, deliverableToEdit.id, input)
        : await createDeliverable(user.id, campaignId, input)

      toast.success(deliverableToEdit ? 'Entregável atualizado!' : 'Entregável adicionado!')
      onSaved(saved)
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar entregável.'
      const planErr = parsePlanBackendError(msg)
      if (planErr) {
        onClose()
        openUpgradeModal({
          title: 'Limite de entregáveis atingido',
          description: planErr.message,
          recommendedSlug:
            planErr.requiredPlan ?? (effectiveSlug === 'free' ? 'creator' : 'creator_pro'),
        })
        return
      }
      toast.error(msg)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={deliverableToEdit ? 'Editar entregável' : 'Novo entregável'}
      description="Ex: 2 vídeos para TikTok, 5 stories, 1 vídeo demonstrativo."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Formato *"
              list="deliverable-formats"
              placeholder="Ex: Vídeo TikTok"
              error={errors.format?.message}
              {...register('format')}
            />
            <datalist id="deliverable-formats">
              {FORMAT_SUGGESTIONS.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
          <Input
            label="Quantidade *"
            inputMode="numeric"
            error={errors.quantity?.message}
            {...register('quantity')}
          />
          <div className="sm:col-span-2">
            <Input
              label="Título (opcional)"
              placeholder="Se vazio, usamos “2x Vídeo TikTok”"
              error={errors.title?.message}
              {...register('title')}
            />
          </div>
          <Select
            label="Status"
            options={(Object.keys(DELIVERABLE_STATUS_LABELS) as DeliverableStatus[]).map((k) => ({
              value: k,
              label: DELIVERABLE_STATUS_LABELS[k],
            }))}
            {...register('status')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <Input label="Gravação" type="date" {...register('recording_date')} />
          <Input label="Edição" type="date" {...register('editing_date')} />
          <Input label="Envio" type="date" {...register('submission_date')} />
          <Input label="Publicação" type="date" {...register('publish_date')} />
        </div>

        <Input
          label="Link do conteúdo"
          placeholder="https://..."
          error={errors.content_url?.message}
          {...register('content_url')}
        />
        <Textarea
          label="Feedback da marca"
          placeholder="Ajustes pedidos, aprovação, comentários..."
          error={errors.brand_feedback?.message}
          {...register('brand_feedback')}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {deliverableToEdit ? 'Salvar alterações' : 'Adicionar entregável'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
