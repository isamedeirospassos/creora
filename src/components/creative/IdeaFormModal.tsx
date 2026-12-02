import { zodResolver } from '@hookform/resolvers/zod'
import { ImagePlus, Trash2 } from 'lucide-react'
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
import {
  createIdea,
  updateIdea,
  uploadIdeaImage,
} from '@/services/creativeService'
import {
  type Brand,
  type Idea,
  IDEA_STATUS_LABELS,
  type IdeaStatus,
} from '@/types/database'

const ideaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Informe o título da ideia.')
    .max(120),
  category: z.string().max(60).optional(),
  status: z.enum(['draft', 'ready', 'converted_to_script', 'archived']),
  brand_id: z.string().optional(),
  campaign_id: z.string().optional(),
  reference_url: z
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
  description: z.string().max(3000).optional(),
  reference_text: z.string().max(2000).optional(),
})

type IdeaFormValues = z.infer<typeof ideaSchema>

const STATUS_OPTIONS = (Object.keys(IDEA_STATUS_LABELS) as IdeaStatus[]).map(
  (k) => ({ value: k, label: IDEA_STATUS_LABELS[k] })
)

const CATEGORY_SUGGESTIONS = [
  'Unboxing',
  'Rotina / GRWM',
  'Antes e depois',
  'Review sincero',
  'Tutorial / Como usar',
  'Storytelling / Problema & Solução',
  'ASMR / Estético',
]

interface IdeaFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Idea) => void
  ideaToEdit?: Idea | null
}

export function IdeaFormModal({
  open,
  onClose,
  onSaved,
  ideaToEdit,
}: IdeaFormModalProps) {
  const { user } = useAuth()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])
  const [imageUrl, setImageUrl] = React.useState<string | null>(null)
  const [isUploading, setIsUploading] = React.useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<IdeaFormValues>({
    resolver: zodResolver(ideaSchema),
    defaultValues: {
      title: '',
      category: '',
      status: 'draft',
      brand_id: '',
      campaign_id: '',
      reference_url: '',
      description: '',
      reference_text: '',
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
    if (ideaToEdit) {
      reset({
        title: ideaToEdit.title,
        category: ideaToEdit.category ?? '',
        status: ideaToEdit.status,
        brand_id: ideaToEdit.brand_id ?? '',
        campaign_id: ideaToEdit.campaign_id ?? '',
        reference_url: ideaToEdit.reference_url ?? '',
        description: ideaToEdit.description ?? '',
        reference_text: ideaToEdit.reference_text ?? '',
      })
      setImageUrl(ideaToEdit.image_url)
    } else {
      reset({
        title: '',
        category: '',
        status: 'draft',
        brand_id: '',
        campaign_id: '',
        reference_url: '',
        description: '',
        reference_text: '',
      })
      setImageUrl(null)
    }
  }, [open, ideaToEdit, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return
    if (file.size > 8 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 8 MB.')
      return
    }
    setIsUploading(true)
    try {
      const url = await uploadIdeaImage(user.id, file)
      setImageUrl(url)
      toast.success('Imagem de referência enviada!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const onSubmit = async (values: IdeaFormValues) => {
    if (!user) return
    try {
      const rawUrl = values.reference_url?.trim()
      const normalizedUrl = rawUrl
        ? rawUrl.startsWith('http')
          ? rawUrl
          : `https://${rawUrl}`
        : null

      const payload = {
        title: values.title,
        category: values.category,
        status: values.status as IdeaStatus,
        brand_id: values.brand_id || null,
        campaign_id: values.campaign_id || null,
        reference_url: normalizedUrl,
        image_url: imageUrl,
        description: values.description,
        reference_text: values.reference_text,
      }

      const saved = ideaToEdit
        ? await updateIdea(user.id, ideaToEdit.id, payload)
        : await createIdea(user.id, payload)

      toast.success(ideaToEdit ? 'Ideia atualizada!' : 'Ideia salva no banco!')
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar ideia.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={ideaToEdit ? 'Editar ideia' : 'Nova ideia criativa'}
      description="Salve referências visuais, ganchos, links e conceitos para futuras campanhas."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Título *"
              placeholder="Ex: POV rotina da manhã com sérum"
              error={errors.title?.message}
              {...register('title')}
            />
          </div>

          <Input
            label="Categoria"
            list="creora-idea-categories"
            placeholder="Unboxing, Tutorial, Review..."
            {...register('category')}
          />
          <datalist id="creora-idea-categories">
            {CATEGORY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          <Select label="Status" options={STATUS_OPTIONS} {...register('status')} />

          <Select
            label="Marca relacionada (opcional)"
            options={[
              { value: '', label: 'Geral / Sem marca' },
              ...brands.map((b) => ({ value: b.id, label: b.name })),
            ]}
            {...register('brand_id')}
            onChange={(e) => {
              setValue('brand_id', e.target.value)
              setValue('campaign_id', '')
            }}
          />

          <Select
            label="Campanha relacionada (opcional)"
            options={[
              { value: '', label: 'Sem campanha vinculada' },
              ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
            {...register('campaign_id')}
          />

          <div className="sm:col-span-2">
            <Input
              label="Link de referência (TikTok, Reels, Pinterest...)"
              placeholder="https://..."
              error={errors.reference_url?.message}
              {...register('reference_url')}
            />
          </div>
        </div>

        {/* Upload de imagem de referência */}
        <div className="flex items-center gap-4 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
          {imageUrl && (
            <img
              src={imageUrl}
              alt="Referência"
              className="h-14 w-14 shrink-0 rounded-xl border border-creora-border object-cover"
            />
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {imageUrl ? 'Trocar imagem' : 'Anexar imagem'}
              </Button>
              {imageUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setImageUrl(null)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </Button>
              )}
            </div>
            <p className="text-[11px] text-creora-muted">
              Print de referência, moodboard ou enquadramento (opcional).
            </p>
          </div>
        </div>

        <Textarea
          label="Descrição da ideia"
          placeholder="Descreva o conceito visual, ritmo, áudio ou formato..."
          {...register('description')}
        />

        <Textarea
          label="Notas de referência"
          placeholder="O que chamou atenção na referência, takes para replicar..."
          {...register('reference_text')}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting || isUploading}
          >
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting} disabled={isUploading}>
            {ideaToEdit ? 'Salvar alterações' : 'Salvar ideia'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
