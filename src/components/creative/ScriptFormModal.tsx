import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import { createScript, updateScript } from '@/services/creativeService'
import {
  type Brand,
  type Idea,
  type Script,
  SCRIPT_STATUS_LABELS,
  type ScriptStatus,
} from '@/types/database'

const scriptSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Informe o título do roteiro.')
    .max(140),
  status: z.enum(['draft', 'approved', 'recorded']),
  brand_id: z.string().optional(),
  campaign_id: z.string().optional(),
  hook: z.string().max(1500).optional(),
  body: z.string().max(4000).optional(),
  product_benefits: z.string().max(2000).optional(),
  cta: z.string().max(1000).optional(),
  caption: z.string().max(2500).optional(),
  hashtags: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
})

type ScriptFormValues = z.infer<typeof scriptSchema>

const STATUS_OPTIONS = (Object.keys(SCRIPT_STATUS_LABELS) as ScriptStatus[]).map(
  (k) => ({ value: k, label: SCRIPT_STATUS_LABELS[k] })
)

interface ScriptFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Script, sourceIdeaId?: string | null) => void
  scriptToEdit?: Script | null
  fromIdea?: Idea | null
}

export function ScriptFormModal({
  open,
  onClose,
  onSaved,
  scriptToEdit,
  fromIdea,
}: ScriptFormModalProps) {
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
  } = useForm<ScriptFormValues>({
    resolver: zodResolver(scriptSchema),
    defaultValues: {
      title: '',
      status: 'draft',
      brand_id: '',
      campaign_id: '',
      hook: '',
      body: '',
      product_benefits: '',
      cta: '',
      caption: '',
      hashtags: '',
      notes: '',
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
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    if (scriptToEdit) {
      reset({
        title: scriptToEdit.title,
        status: scriptToEdit.status,
        brand_id: scriptToEdit.brand_id ?? '',
        campaign_id: scriptToEdit.campaign_id ?? '',
        hook: scriptToEdit.hook ?? '',
        body: scriptToEdit.body ?? '',
        product_benefits: scriptToEdit.product_benefits ?? '',
        cta: scriptToEdit.cta ?? '',
        caption: scriptToEdit.caption ?? '',
        hashtags: scriptToEdit.hashtags ?? '',
        notes: scriptToEdit.notes ?? '',
      })
    } else if (fromIdea) {
      reset({
        title: fromIdea.title,
        status: 'draft',
        brand_id: fromIdea.brand_id ?? '',
        campaign_id: fromIdea.campaign_id ?? '',
        hook: '',
        body: fromIdea.description ?? '',
        product_benefits: '',
        cta: '',
        caption: '',
        hashtags: '',
        notes: [fromIdea.reference_text, fromIdea.reference_url]
          .filter(Boolean)
          .join('\n'),
      })
    } else {
      reset({
        title: '',
        status: 'draft',
        brand_id: '',
        campaign_id: '',
        hook: '',
        body: '',
        product_benefits: '',
        cta: '',
        caption: '',
        hashtags: '',
        notes: '',
      })
    }
  }, [open, scriptToEdit, fromIdea, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const onSubmit = async (values: ScriptFormValues) => {
    if (!user) return
    try {
      const ideaId = scriptToEdit ? scriptToEdit.idea_id : fromIdea?.id ?? null
      const payload = {
        idea_id: ideaId,
        brand_id: values.brand_id || null,
        campaign_id: values.campaign_id || null,
        title: values.title,
        status: values.status as ScriptStatus,
        hook: values.hook,
        body: values.body,
        product_benefits: values.product_benefits,
        cta: values.cta,
        caption: values.caption,
        hashtags: values.hashtags,
        notes: values.notes,
      }

      const saved = scriptToEdit
        ? await updateScript(user.id, scriptToEdit.id, payload)
        : await createScript(user.id, payload)

      toast.success(
        scriptToEdit
          ? 'Roteiro atualizado!'
          : fromIdea
            ? 'Ideia transformada em roteiro!'
            : 'Roteiro criado!'
      )
      onSaved(saved, fromIdea?.id)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar roteiro.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        scriptToEdit
          ? 'Editar roteiro'
          : fromIdea
            ? 'Transformar ideia em roteiro'
            : 'Novo roteiro UGC'
      }
      description="Estruture gancho, desenvolvimento, benefícios, CTA, legenda e hashtags."
      maxWidthClassName="max-w-3xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Título do roteiro *"
            placeholder="Ex: Vídeo TikTok — Gancho dor de pele seca"
            error={errors.title?.message}
            {...register('title')}
          />

          <Select label="Status" options={STATUS_OPTIONS} {...register('status')} />

          <Select
            label="Marca vinculada (opcional)"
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
            label="Campanha vinculada (opcional)"
            options={[
              { value: '', label: 'Sem campanha vinculada' },
              ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
            {...register('campaign_id')}
          />
        </div>

        <Textarea
          label="Gancho inicial (3 primeiros segundos)"
          placeholder="Frase ou cena inicial para prender atenção..."
          className="min-h-[72px]"
          {...register('hook')}
        />

        <Textarea
          label="Desenvolvimento"
          placeholder="Cenas, falas, demonstração passo a passo..."
          className="min-h-[110px]"
          {...register('body')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Textarea
            label="Benefícios do produto"
            placeholder="Diferenciais e pontos que devem aparecer na fala..."
            {...register('product_benefits')}
          />
          <Textarea
            label="Chamada para ação (CTA)"
            placeholder="Ex: Clique no link da bio e use meu cupom..."
            {...register('cta')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Textarea
            label="Legenda sugerida"
            placeholder="Texto para a legenda do post..."
            {...register('caption')}
          />
          <div className="space-y-4">
            <Input
              label="Hashtags"
              placeholder="#ugc #skincare #rotina"
              {...register('hashtags')}
            />
            <Textarea
              label="Observações de gravação"
              placeholder="Iluminação, enquadramento, música, tempo máximo..."
              className="min-h-[72px]"
              {...register('notes')}
            />
          </div>
        </div>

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
            {scriptToEdit ? 'Salvar roteiro' : 'Criar roteiro'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
