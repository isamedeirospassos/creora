import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import { createContract, updateContract } from '@/services/contractsService'
import {
  type Brand,
  type Contract,
  CONTRACT_STATUS_LABELS,
  type ContractStatus,
} from '@/types/database'

const contractSchema = z
  .object({
    title: z.string().trim().min(2, 'Informe o título do contrato.').max(140),
    brand_id: z.string().min(1, 'Selecione a marca.'),
    campaign_id: z.string().optional(),
    start_date: z.string().optional(),
    end_date: z.string().optional(),
    image_rights_end_date: z.string().optional(),
    has_exclusivity: z.boolean(),
    exclusivity_details: z.string().max(500).optional(),
    max_revisions: z
      .string()
      .refine(
        (v) => /^\d+$/.test(v.trim()) && Number(v) >= 0 && Number(v) <= 50,
        'Informe um número válido (0 a 50).'
      ),
    status: z.enum(['draft', 'active', 'expired', 'cancelled']),
    notes: z.string().max(3000).optional(),
  })
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
    path: ['end_date'],
    message: 'A data de término não pode ser anterior ao início.',
  })

type ContractFormValues = z.infer<typeof contractSchema>

const STATUS_OPTIONS = (Object.keys(CONTRACT_STATUS_LABELS) as ContractStatus[]).map(
  (k) => ({ value: k, label: CONTRACT_STATUS_LABELS[k] })
)

interface ContractFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Contract) => void
  contractToEdit?: Contract | null
}

export function ContractFormModal({
  open,
  onClose,
  onSaved,
  contractToEdit,
}: ContractFormModalProps) {
  const { user } = useAuth()
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [brandsLoaded, setBrandsLoaded] = React.useState(false)
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ContractFormValues>({
    resolver: zodResolver(contractSchema),
    defaultValues: {
      title: '',
      brand_id: '',
      campaign_id: '',
      start_date: '',
      end_date: '',
      image_rights_end_date: '',
      has_exclusivity: false,
      exclusivity_details: '',
      max_revisions: '2',
      status: 'active',
      notes: '',
    },
  })

  const selectedBrandId = useWatch({ control, name: 'brand_id' })
  const hasExclusivity = useWatch({ control, name: 'has_exclusivity' })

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
    if (contractToEdit) {
      reset({
        title: contractToEdit.title,
        brand_id: contractToEdit.brand_id,
        campaign_id: contractToEdit.campaign_id ?? '',
        start_date: contractToEdit.start_date ?? '',
        end_date: contractToEdit.end_date ?? '',
        image_rights_end_date: contractToEdit.image_rights_end_date ?? '',
        has_exclusivity: contractToEdit.has_exclusivity,
        exclusivity_details: contractToEdit.exclusivity_details ?? '',
        max_revisions: String(contractToEdit.max_revisions),
        status: contractToEdit.status,
        notes: contractToEdit.notes ?? '',
      })
    } else {
      reset({
        title: '',
        brand_id: '',
        campaign_id: '',
        start_date: '',
        end_date: '',
        image_rights_end_date: '',
        has_exclusivity: false,
        exclusivity_details: '',
        max_revisions: '2',
        status: 'active',
        notes: '',
      })
    }
  }, [open, contractToEdit, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const onSubmit = async (values: ContractFormValues) => {
    if (!user) return
    try {
      const payload = {
        title: values.title,
        brand_id: values.brand_id,
        campaign_id: values.campaign_id || null,
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        image_rights_end_date: values.image_rights_end_date || null,
        has_exclusivity: values.has_exclusivity,
        exclusivity_details: values.exclusivity_details,
        max_revisions: Number(values.max_revisions),
        status: values.status as ContractStatus,
        notes: values.notes,
      }

      const saved = contractToEdit
        ? await updateContract(user.id, contractToEdit.id, payload)
        : await createContract(user.id, payload)

      toast.success(
        contractToEdit ? 'Contrato atualizado!' : 'Contrato cadastrado!'
      )
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar contrato.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={contractToEdit ? 'Editar contrato' : 'Novo contrato'}
      description="Registre vigência, prazo de direito de uso de imagem, exclusividade e revisões."
      maxWidthClassName="max-w-2xl"
    >
      {brandsLoaded && brands.length === 0 ? (
        <div className="space-y-3 py-3 text-center">
          <p className="text-sm text-creora-text">
            Cadastre primeiro uma marca para registrar um contrato.
          </p>
          <Link to="/marcas?nova=1" onClick={onClose}>
            <Button>Cadastrar marca</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Título do contrato *"
                placeholder="Ex: Contrato Campanha Verão — Uso de Imagem 6 meses"
                error={errors.title?.message}
                {...register('title')}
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
                { value: '', label: 'Sem campanha vinculada' },
                ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
              ]}
              {...register('campaign_id')}
            />

            <Select label="Status" options={STATUS_OPTIONS} {...register('status')} />

            <Input
              label="Quantidade de revisões incluídas"
              inputMode="numeric"
              error={errors.max_revisions?.message}
              {...register('max_revisions')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Data de início" type="date" {...register('start_date')} />
            <Input
              label="Data de término"
              type="date"
              error={errors.end_date?.message}
              {...register('end_date')}
            />
            <Input
              label="Prazo uso de imagem"
              type="date"
              {...register('image_rights_end_date')}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-creora-border bg-creora-bg/60 p-3.5">
            <label className="flex items-center gap-2.5 text-sm font-medium text-creora-text cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-creora-border text-creora-purple focus:ring-creora-purple"
                {...register('has_exclusivity')}
              />
              <span>Possui cláusula de exclusividade</span>
            </label>

            {hasExclusivity && (
              <Input
                label="Detalhes da exclusividade"
                placeholder="Ex: Exclusividade no segmento de skincare por 90 dias"
                {...register('exclusivity_details')}
              />
            )}
          </div>

          <Textarea
            label="Observações e cláusulas importantes"
            placeholder="Condições de pagamento, multas, renovação automática, tráfego pago..."
            {...register('notes')}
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
              {contractToEdit ? 'Salvar alterações' : 'Cadastrar contrato'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
