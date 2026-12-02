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
import { useSubscription } from '@/contexts/SubscriptionContext'
import { isValidMoney, moneyToInput, parseMoney } from '@/lib/money'
import { parsePlanBackendError } from '@/lib/planRules'
import { listBrands } from '@/services/brandService'
import {
  createCampaign,
  listContractsByBrand,
  updateCampaign,
} from '@/services/campaignService'
import {
  CAMPAIGN_STATUS_LABELS,
  type Brand,
  type Campaign,
  type CampaignStatus,
  PARTNERSHIP_LABELS,
  type PartnershipType,
} from '@/types/database'

const moneyField = z
  .string()
  .refine(isValidMoney, 'Informe um valor válido (ex: 1500 ou 1.500,50).')

const campaignSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome da campanha.').max(120, 'Máximo de 120 caracteres.'),
    brand_id: z.string().min(1, 'Selecione a marca.'),
    partnership_type: z.enum(['paid', 'barter', 'hybrid', 'affiliate']),
    status: z.enum([
      'planning',
      'awaiting_product',
      'in_production',
      'recording',
      'editing',
      'sent_for_approval',
      'awaiting_adjustments',
      'approved',
      'delivered',
      'cancelled',
    ]),
    start_date: z.string().optional(),
    due_date: z.string().optional(),
    agreed_amount: moneyField,
    barter_value: moneyField,
    contract_id: z.string().optional(),
    briefing: z.string().max(5000, 'Máximo de 5000 caracteres.').optional(),
    notes: z.string().max(3000, 'Máximo de 3000 caracteres.').optional(),
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, {
    path: ['due_date'],
    message: 'O prazo final não pode ser anterior à data de início.',
  })

type CampaignFormValues = z.infer<typeof campaignSchema>

const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((k) => ({ value: k, label: labels[k] }))

const EMPTY: CampaignFormValues = {
  name: '',
  brand_id: '',
  partnership_type: 'paid',
  status: 'planning',
  start_date: '',
  due_date: '',
  agreed_amount: '',
  barter_value: '',
  contract_id: '',
  briefing: '',
  notes: '',
}

interface CampaignFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Campaign) => void
  campaignToEdit?: Campaign | null
  defaultBrandId?: string
}

export function CampaignFormModal({
  open,
  onClose,
  onSaved,
  campaignToEdit,
  defaultBrandId,
}: CampaignFormModalProps) {
  const { user } = useAuth()
  const { effectiveSlug, openUpgradeModal, refreshSubscription } = useSubscription()
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [brandsLoaded, setBrandsLoaded] = React.useState(false)
  const [contracts, setContracts] = React.useState<Array<{ id: string; title: string }>>([])

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignSchema),
    defaultValues: EMPTY,
  })

  const brandId = useWatch({ control, name: 'brand_id' })
  const partnership = useWatch({ control, name: 'partnership_type' }) as PartnershipType

  React.useEffect(() => {
    if (!open) return
    let active = true
    listBrands()
      .then((res) => {
        if (active) {
          setBrands(res)
          setBrandsLoaded(true)
        }
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Erro ao carregar marcas.'))
    return () => {
      active = false
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    if (campaignToEdit) {
      reset({
        name: campaignToEdit.name,
        brand_id: campaignToEdit.brand_id,
        partnership_type: campaignToEdit.partnership_type,
        status: campaignToEdit.status,
        start_date: campaignToEdit.start_date ?? '',
        due_date: campaignToEdit.due_date ?? '',
        agreed_amount: moneyToInput(Number(campaignToEdit.agreed_amount)),
        barter_value: moneyToInput(Number(campaignToEdit.barter_value)),
        contract_id: campaignToEdit.contract_id ?? '',
        briefing: campaignToEdit.briefing ?? '',
        notes: campaignToEdit.notes ?? '',
      })
    } else {
      reset({ ...EMPTY, brand_id: defaultBrandId ?? '' })
    }
  }, [open, campaignToEdit, defaultBrandId, reset])

  React.useEffect(() => {
    if (!open || !brandId) {
      setContracts([])
      return
    }
    let active = true
    listContractsByBrand(brandId)
      .then((res) => active && setContracts(res))
      .catch(() => active && setContracts([]))
    return () => {
      active = false
    }
  }, [open, brandId])

  const onSubmit = async (values: CampaignFormValues) => {
    if (!user) return
    try {
      const input = {
        brand_id: values.brand_id,
        name: values.name,
        partnership_type: values.partnership_type,
        status: values.status as CampaignStatus,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
        agreed_amount: parseMoney(values.agreed_amount),
        barter_value: parseMoney(values.barter_value),
        contract_id: values.contract_id || null,
        briefing: values.briefing,
        notes: values.notes,
      }
      const saved = campaignToEdit
        ? await updateCampaign(user.id, campaignToEdit.id, input)
        : await createCampaign(user.id, input)

      void refreshSubscription()
      toast.success(campaignToEdit ? 'Campanha atualizada!' : 'Campanha cadastrada!')
      onSaved(saved)
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar campanha.'
      const planErr = parsePlanBackendError(msg)
      if (planErr) {
        onClose()
        openUpgradeModal({
          title: 'Limite de campanhas ativas atingido',
          description: planErr.message,
          recommendedSlug:
            planErr.requiredPlan ?? (effectiveSlug === 'free' ? 'creator' : 'creator_pro'),
        })
        return
      }
      toast.error(msg)
    }
  }

  const noBrands = brandsLoaded && brands.length === 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={campaignToEdit ? 'Editar campanha' : 'Nova campanha'}
      description="Toda campanha precisa estar vinculada a uma marca."
      maxWidthClassName="max-w-2xl"
    >
      {noBrands ? (
        <div className="space-y-3 py-2 text-center">
          <p className="text-sm text-creora-text">
            Você ainda não tem marcas cadastradas. Cadastre uma marca antes de criar a campanha.
          </p>
          <Link to="/marcas?nova=1" onClick={onClose}>
            <Button>Cadastrar marca</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Nome da campanha *"
                placeholder="Ex: Lançamento Verão 2027"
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
            />

            <Select
              label="Tipo de parceria *"
              options={toOptions(PARTNERSHIP_LABELS)}
              {...register('partnership_type')}
            />

            <Input label="Data de início" type="date" {...register('start_date')} />
            <Input
              label="Prazo final"
              type="date"
              error={errors.due_date?.message}
              {...register('due_date')}
            />

            {partnership !== 'barter' && (
              <Input
                label="Valor combinado (R$)"
                inputMode="decimal"
                placeholder="0,00"
                error={errors.agreed_amount?.message}
                hint={partnership === 'affiliate' ? 'Opcional: comissão fixa, se houver.' : undefined}
                {...register('agreed_amount')}
              />
            )}
            {partnership !== 'paid' && (
              <Input
                label="Valor estimado da permuta (R$)"
                inputMode="decimal"
                placeholder="0,00"
                error={errors.barter_value?.message}
                hint="Registrado à parte: nunca entra no faturamento recebido."
                {...register('barter_value')}
              />
            )}

            <Select
              label="Status"
              options={toOptions(CAMPAIGN_STATUS_LABELS)}
              {...register('status')}
            />

            <Select
              label="Contrato relacionado"
              disabled={!brandId || contracts.length === 0}
              options={[
                {
                  value: '',
                  label: !brandId
                    ? 'Selecione a marca primeiro'
                    : contracts.length === 0
                      ? 'Nenhum contrato cadastrado'
                      : 'Sem contrato vinculado',
                },
                ...contracts.map((c) => ({ value: c.id, label: c.title })),
              ]}
              {...register('contract_id')}
            />
          </div>

          <Textarea
            label="Briefing"
            placeholder="Objetivo, mensagens-chave, o que a marca espera do conteúdo..."
            error={errors.briefing?.message}
            {...register('briefing')}
          />
          <Textarea
            label="Observações"
            placeholder="Detalhes adicionais, combinados, restrições..."
            error={errors.notes?.message}
            {...register('notes')}
          />

          <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {campaignToEdit ? 'Salvar alterações' : 'Criar campanha'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
