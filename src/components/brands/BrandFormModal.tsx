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
import { useSubscription } from '@/contexts/SubscriptionContext'
import { getInitials } from '@/lib/formatters'
import { parsePlanBackendError } from '@/lib/planRules'
import {
  createBrand,
  updateBrand,
  uploadBrandLogo,
} from '@/services/brandService'
import {
  BRAND_STATUS_CONFIG,
  type Brand,
  type BrandStatus,
} from '@/types/database'

const brandSchema = z.object({
  name: z
    .string()
    .min(2, 'Informe o nome da marca (mínimo 2 caracteres).')
    .max(100, 'Máximo de 100 caracteres.'),
  segment: z.string().max(80, 'Máximo de 80 caracteres.').optional(),
  status: z.enum([
    'prospecting',
    'first_contact',
    'negotiation',
    'active',
    'paused',
    'ended',
  ]),
  website: z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val || val.trim() === '') return true
        const normalized = val.startsWith('http') ? val : `https://${val}`
        try {
          new URL(normalized)
          return true
        } catch {
          return false
        }
      },
      { message: 'Informe um endereço de site válido (ex: marca.com.br).' }
    ),
  instagram: z.string().max(60, 'Máximo de 60 caracteres.').optional(),
  contact_name: z.string().max(80, 'Máximo de 80 caracteres.').optional(),
  contact_email: z
    .string()
    .optional()
    .refine(
      (val) => !val || val.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      { message: 'Informe um e-mail de contato válido.' }
    ),
  contact_phone: z.string().max(30, 'Máximo de 30 caracteres.').optional(),
  first_contact_date: z.string().optional(),
  notes: z.string().max(2000, 'Máximo de 2000 caracteres.').optional(),
})

type BrandFormValues = z.infer<typeof brandSchema>

const STATUS_OPTIONS: Array<{ value: BrandStatus; label: string }> = (
  Object.keys(BRAND_STATUS_CONFIG) as BrandStatus[]
).map((key) => ({
  value: key,
  label: BRAND_STATUS_CONFIG[key].label,
}))

interface BrandFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Brand) => void
  brandToEdit?: Brand | null
}

export function BrandFormModal({
  open,
  onClose,
  onSaved,
  brandToEdit,
}: BrandFormModalProps) {
  const { user } = useAuth()
  const { openUpgradeModal, refreshSubscription } = useSubscription()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [logoUrl, setLogoUrl] = React.useState<string | null>(null)
  const [isUploadingLogo, setIsUploadingLogo] = React.useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<BrandFormValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      name: '',
      segment: '',
      status: 'prospecting',
      website: '',
      instagram: '',
      contact_name: '',
      contact_email: '',
      contact_phone: '',
      first_contact_date: '',
      notes: '',
    },
  })

  const watchedName = useWatch({ control, name: 'name' })

  React.useEffect(() => {
    if (!open) return
    if (brandToEdit) {
      reset({
        name: brandToEdit.name,
        segment: brandToEdit.segment ?? '',
        status: brandToEdit.status,
        website: brandToEdit.website ?? '',
        instagram: brandToEdit.instagram ?? '',
        contact_name: brandToEdit.contact_name ?? '',
        contact_email: brandToEdit.contact_email ?? '',
        contact_phone: brandToEdit.contact_phone ?? '',
        first_contact_date: brandToEdit.first_contact_date ?? '',
        notes: brandToEdit.notes ?? '',
      })
      setLogoUrl(brandToEdit.logo_url)
    } else {
      reset({
        name: '',
        segment: '',
        status: 'prospecting',
        website: '',
        instagram: '',
        contact_name: '',
        contact_email: '',
        contact_phone: '',
        first_contact_date: '',
        notes: '',
      })
      setLogoUrl(null)
    }
  }, [open, brandToEdit, reset])

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return

    if (file.size > 5 * 1024 * 1024) {
      toast.error('O arquivo de logo deve ter no máximo 5 MB.')
      return
    }

    setIsUploadingLogo(true)
    try {
      const uploaded = await uploadBrandLogo(user.id, file)
      setLogoUrl(uploaded)
      toast.success('Logo enviada com sucesso!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar logo.')
    } finally {
      setIsUploadingLogo(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const onSubmit = async (values: BrandFormValues) => {
    if (!user) return
    try {
      const normalizedWebsite =
        values.website && values.website.trim().length > 0
          ? values.website.trim().startsWith('http')
            ? values.website.trim()
            : `https://${values.website.trim()}`
          : null

      const normalizedInsta =
        values.instagram && values.instagram.trim().length > 0
          ? values.instagram.trim().startsWith('@')
            ? values.instagram.trim()
            : `@${values.instagram.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '')}`
          : null

      const payload = {
        name: values.name,
        logo_url: logoUrl,
        segment: values.segment,
        status: values.status,
        website: normalizedWebsite,
        instagram: normalizedInsta,
        contact_name: values.contact_name,
        contact_email: values.contact_email,
        contact_phone: values.contact_phone,
        first_contact_date: values.first_contact_date || null,
        notes: values.notes,
      }

      const saved = brandToEdit
        ? await updateBrand(user.id, brandToEdit.id, payload)
        : await createBrand(user.id, payload)

      void refreshSubscription()
      toast.success(
        brandToEdit
          ? 'Marca atualizada com sucesso!'
          : 'Marca cadastrada com sucesso!'
      )
      onSaved(saved)
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar marca.'
      const planErr = parsePlanBackendError(msg)
      if (planErr) {
        onClose()
        openUpgradeModal({
          title: 'Limite de marcas atingido',
          description: planErr.message,
          recommendedSlug: planErr.requiredPlan ?? 'creator',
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
      title={brandToEdit ? 'Editar marca' : 'Cadastrar nova marca'}
      description="Registre os dados principais, status comercial e informações de contato."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {/* Upload de Logo */}
        <div className="flex items-center gap-4 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-creora-border bg-white font-heading text-base font-semibold text-creora-purple">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo da marca"
                className="h-full w-full object-cover"
              />
            ) : (
              getInitials(watchedName || 'Marca')
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isUploadingLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {logoUrl ? 'Trocar logo' : 'Enviar logo'}
              </Button>
              {logoUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLogoUrl(null)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </Button>
              )}
            </div>
            <p className="text-[11px] text-creora-muted">
              Opcional • PNG, JPG, WebP ou SVG até 5 MB.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome da marca *"
            placeholder="Ex: Glow Skincare"
            error={errors.name?.message}
            {...register('name')}
          />

          <Select
            label="Status atual *"
            options={STATUS_OPTIONS}
            error={errors.status?.message}
            {...register('status')}
          />

          <Input
            label="Segmento"
            placeholder="Ex: Beleza, Moda, Bem-estar"
            error={errors.segment?.message}
            {...register('segment')}
          />

          <Input
            label="Data do primeiro contato"
            type="date"
            error={errors.first_contact_date?.message}
            {...register('first_contact_date')}
          />

          <Input
            label="Instagram"
            placeholder="@nomedamarca"
            error={errors.instagram?.message}
            {...register('instagram')}
          />

          <Input
            label="Site"
            placeholder="https://nomedamarca.com.br"
            error={errors.website?.message}
            {...register('website')}
          />
        </div>

        <div className="border-t border-creora-border pt-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-creora-muted">
            Pessoa de contato na marca / agência
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Nome do contato"
              placeholder="Ex: Juliana Mendes"
              error={errors.contact_name?.message}
              {...register('contact_name')}
            />
            <Input
              label="E-mail"
              type="email"
              placeholder="contato@marca.com"
              error={errors.contact_email?.message}
              {...register('contact_email')}
            />
            <Input
              label="Telefone / WhatsApp"
              placeholder="(11) 99999-9999"
              error={errors.contact_phone?.message}
              {...register('contact_phone')}
            />
          </div>
        </div>

        <Textarea
          label="Observações"
          placeholder="Preferências da marca, briefing inicial, valores negociados ou detalhes importantes..."
          error={errors.notes?.message}
          {...register('notes')}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting || isUploadingLogo}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting}
            disabled={isUploadingLogo}
          >
            {brandToEdit ? 'Salvar alterações' : 'Cadastrar marca'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
