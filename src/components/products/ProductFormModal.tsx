import { zodResolver } from '@hookform/resolvers/zod'
import { ImagePlus, Trash2 } from 'lucide-react'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { getInitials } from '@/lib/formatters'
import { isValidMoney, moneyToInput, parseMoney } from '@/lib/money'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import {
  createProduct,
  updateProduct,
  uploadProductPhoto,
} from '@/services/productsService'
import {
  type Brand,
  type Product,
  PRODUCT_STATUS_LABELS,
  type ProductStatus,
} from '@/types/database'

const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Informe o nome do produto.')
    .max(120, 'Máximo de 120 caracteres.'),
  brand_id: z.string().min(1, 'Selecione a marca.'),
  campaign_id: z.string().optional(),
  estimated_value: z.string().refine(isValidMoney, 'Informe um valor válido.'),
  shipped_date: z.string().optional(),
  received_date: z.string().optional(),
  tracking_code: z.string().max(80).optional(),
  content_due_date: z.string().optional(),
  status: z.enum([
    'awaiting_shipment',
    'shipped',
    'received',
    'pending_content',
    'content_produced',
    'finished',
  ]),
  notes: z.string().max(2000).optional(),
})

type ProductFormValues = z.infer<typeof productSchema>

const STATUS_OPTIONS = (Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map(
  (k) => ({ value: k, label: PRODUCT_STATUS_LABELS[k] })
)

interface ProductFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Product) => void
  productToEdit?: Product | null
}

export function ProductFormModal({
  open,
  onClose,
  onSaved,
  productToEdit,
}: ProductFormModalProps) {
  const { user } = useAuth()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [brandsLoaded, setBrandsLoaded] = React.useState(false)
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null)
  const [isUploading, setIsUploading] = React.useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      brand_id: '',
      campaign_id: '',
      estimated_value: '',
      shipped_date: '',
      received_date: '',
      tracking_code: '',
      content_due_date: '',
      status: 'awaiting_shipment',
      notes: '',
    },
  })

  const selectedBrandId = useWatch({ control, name: 'brand_id' })
  const watchedName = useWatch({ control, name: 'name' })

  React.useEffect(() => {
    if (!open) return
    let active = true
    Promise.all([listBrands(), listCampaigns()])
      .then(([b, c]) => {
        if (!active) return
        setBrands(b)
        setCampaigns(c)
        setBrandsLoaded(true)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    if (productToEdit) {
      reset({
        name: productToEdit.name,
        brand_id: productToEdit.brand_id,
        campaign_id: productToEdit.campaign_id ?? '',
        estimated_value: moneyToInput(Number(productToEdit.estimated_value)),
        shipped_date: productToEdit.shipped_date ?? '',
        received_date: productToEdit.received_date ?? '',
        tracking_code: productToEdit.tracking_code ?? '',
        content_due_date: productToEdit.content_due_date ?? '',
        status: productToEdit.status,
        notes: productToEdit.notes ?? '',
      })
      setPhotoUrl(productToEdit.photo_url)
    } else {
      reset({
        name: '',
        brand_id: '',
        campaign_id: '',
        estimated_value: '',
        shipped_date: '',
        received_date: '',
        tracking_code: '',
        content_due_date: '',
        status: 'awaiting_shipment',
        notes: '',
      })
      setPhotoUrl(null)
    }
  }, [open, productToEdit, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return
    if (file.size > 8 * 1024 * 1024) {
      toast.error('A foto deve ter no máximo 8 MB.')
      return
    }
    setIsUploading(true)
    try {
      const url = await uploadProductPhoto(user.id, file)
      setPhotoUrl(url)
      toast.success('Foto enviada!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar foto.')
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const onSubmit = async (values: ProductFormValues) => {
    if (!user) return
    try {
      const payload = {
        name: values.name,
        brand_id: values.brand_id,
        campaign_id: values.campaign_id || null,
        photo_url: photoUrl,
        estimated_value: parseMoney(values.estimated_value),
        shipped_date: values.shipped_date || null,
        received_date: values.received_date || null,
        tracking_code: values.tracking_code,
        content_due_date: values.content_due_date || null,
        status: values.status as ProductStatus,
        notes: values.notes,
      }
      const saved = productToEdit
        ? await updateProduct(user.id, productToEdit.id, payload)
        : await createProduct(user.id, payload)

      toast.success(productToEdit ? 'Produto atualizado!' : 'Produto cadastrado!')
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar produto.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={productToEdit ? 'Editar produto' : 'Novo produto recebido'}
      description="Cadastre recebidos com ou sem campanha vinculada."
      maxWidthClassName="max-w-2xl"
    >
      {brandsLoaded && brands.length === 0 ? (
        <div className="space-y-3 py-3 text-center">
          <p className="text-sm text-creora-text">
            Cadastre primeiro a marca que enviou o produto.
          </p>
          <Link to="/marcas?nova=1" onClick={onClose}>
            <Button>Cadastrar marca</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="flex items-center gap-4 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-creora-border bg-white font-heading text-sm font-semibold text-creora-purple">
              {photoUrl ? (
                <img src={photoUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                getInitials(watchedName || 'Produto')
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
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
                  {photoUrl ? 'Trocar foto' : 'Enviar foto'}
                </Button>
                {photoUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPhotoUrl(null)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-creora-muted">
                Opcional • JPG, PNG ou WebP até 8 MB.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Nome do produto *"
                placeholder="Ex: Sérum Facial Vitamina C 30ml"
                error={errors.name?.message}
                {...register('name')}
              />
            </div>

            <Select
              label="Marca *"
              options={[
                { value: '', label: brandsLoaded ? 'Selecione a marca' : 'Carregando...' },
                ...brands.map((b) => ({ value: b.id, label: b.name })),
              ]}
              error={errors.brand_id?.message}
              {...register('brand_id')}
              onChange={(e) => {
                setValue('brand_id', e.target.value)
                setValue('campaign_id', '')
              }}
            />

            <Select
              label="Campanha relacionada (opcional)"
              options={[
                { value: '', label: 'Avulso / Sem campanha vinculada' },
                ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
              ]}
              {...register('campaign_id')}
            />

            <Select
              label="Status *"
              options={STATUS_OPTIONS}
              {...register('status')}
            />

            <Input
              label="Valor estimado (R$)"
              inputMode="decimal"
              placeholder="0,00"
              error={errors.estimated_value?.message}
              {...register('estimated_value')}
            />

            <Input
              label="Código de rastreamento"
              placeholder="Ex: BR123456789BR"
              {...register('tracking_code')}
            />

            <Input
              label="Prazo para produzir conteúdo"
              type="date"
              {...register('content_due_date')}
            />

            <Input label="Data de envio" type="date" {...register('shipped_date')} />
            <Input label="Data de recebimento" type="date" {...register('received_date')} />
          </div>

          <Textarea
            label="Observações"
            placeholder="Variação/cor recebida, estado da embalagem, instruções..."
            {...register('notes')}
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
              {productToEdit ? 'Salvar alterações' : 'Cadastrar produto'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
