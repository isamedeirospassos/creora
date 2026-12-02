import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { createTask, updateTask } from '@/services/agendaService'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import {
  type Brand,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from '@/types/database'

const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Informe o título da tarefa.')
    .max(140, 'Máximo de 140 caracteres.'),
  brand_id: z.string().optional(),
  campaign_id: z.string().optional(),
  due_date: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high']),
  status: z.enum(['pending', 'in_progress', 'completed']),
  description: z.string().max(2000, 'Máximo de 2000 caracteres.').optional(),
})

type TaskFormValues = z.infer<typeof taskSchema>

const PRIORITY_OPTIONS = (Object.keys(TASK_PRIORITY_LABELS) as TaskPriority[]).map(
  (k) => ({ value: k, label: TASK_PRIORITY_LABELS[k] })
)

const STATUS_OPTIONS = (Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((k) => ({
  value: k,
  label: TASK_STATUS_LABELS[k],
}))

interface TaskFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: TaskItem) => void
  taskToEdit?: TaskItem | null
}

export function TaskFormModal({
  open,
  onClose,
  onSaved,
  taskToEdit,
}: TaskFormModalProps) {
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
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      brand_id: '',
      campaign_id: '',
      due_date: '',
      priority: 'medium',
      status: 'pending',
      description: '',
    },
  })

  const selectedBrandId = useWatch({ control, name: 'brand_id' })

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
        // segue mesmo sem listas
      })
    return () => {
      active = false
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    if (taskToEdit) {
      reset({
        title: taskToEdit.title,
        brand_id: taskToEdit.brand_id ?? '',
        campaign_id: taskToEdit.campaign_id ?? '',
        due_date: taskToEdit.due_date ?? '',
        priority: taskToEdit.priority,
        status: taskToEdit.status,
        description: taskToEdit.description ?? '',
      })
    } else {
      reset({
        title: '',
        brand_id: '',
        campaign_id: '',
        due_date: '',
        priority: 'medium',
        status: 'pending',
        description: '',
      })
    }
  }, [open, taskToEdit, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const onSubmit = async (values: TaskFormValues) => {
    if (!user) return
    try {
      const payload = {
        title: values.title,
        brand_id: values.brand_id || null,
        campaign_id: values.campaign_id || null,
        due_date: values.due_date || null,
        priority: values.priority,
        status: values.status,
        description: values.description,
      }
      const saved = taskToEdit
        ? await updateTask(user.id, taskToEdit.id, payload)
        : await createTask(user.id, payload)

      toast.success(taskToEdit ? 'Tarefa atualizada!' : 'Tarefa criada!')
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar tarefa.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={taskToEdit ? 'Editar tarefa' : 'Nova tarefa'}
      description="Organize pendências criativas, envios de nota fiscal, aprovações e lembretes."
      maxWidthClassName="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Título da tarefa *"
          placeholder="Ex: Enviar mídia kit atualizado ou separar figurino"
          error={errors.title?.message}
          {...register('title')}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Prazo" type="date" {...register('due_date')} />
          <Select
            label="Prioridade"
            options={PRIORITY_OPTIONS}
            {...register('priority')}
          />
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            {...register('status')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Marca (opcional)"
            options={[
              { value: '', label: 'Sem marca' },
              ...brands.map((b) => ({ value: b.id, label: b.name })),
            ]}
            {...register('brand_id')}
            onChange={(e) => {
              setValue('brand_id', e.target.value)
              setValue('campaign_id', '')
            }}
          />
          <Select
            label="Campanha (opcional)"
            options={[
              { value: '', label: 'Sem campanha' },
              ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
            {...register('campaign_id')}
          />
        </div>

        <Textarea
          label="Detalhes"
          placeholder="Anotações rápidas sobre esta tarefa..."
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
            {taskToEdit ? 'Salvar alterações' : 'Adicionar tarefa'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
