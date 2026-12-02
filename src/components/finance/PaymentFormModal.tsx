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
import { isValidMoney, moneyToInput, parseMoney } from '@/lib/money'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import { createPayment, updatePayment } from '@/services/financeService'
import {
  type Brand,
  type Payment,
  PAYMENT_CATEGORY_LABELS,
  PAYMENT_STATUS_LABELS,
  type PaymentCategory,
  type PaymentStatus,
} from '@/types/database'

const paymentSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Informe uma descrição.')
    .max(140, 'Máximo de 140 caracteres.'),
  category: z.enum(['paid_campaign', 'advance', 'affiliate', 'commission', 'other']),
  brand_id: z.string().optional(),
  campaign_id: z.string().optional(),
  amount: z
    .string()
    .refine(
      (v) => {
        const n = parseMoney(v)
        return !Number.isNaN(n) && n > 0
      },
      'Informe um valor maior que zero (ex: 1200 ou 1.200,00).'
    ),
  expected_date: z.string().min(1, 'Informe a data prevista.'),
  received_date: z.string().optional(),
  payment_method: z.string().max(60).optional(),
  status: z.enum(['pending', 'partially_received', 'received', 'overdue']),
  amount_received: z.string().refine(isValidMoney, 'Informe um valor válido.'),
  installments: z.string(),
  notes: z.string().max(2000).optional(),
})

type PaymentFormValues = z.infer<typeof paymentSchema>

const CATEGORY_OPTIONS = (Object.keys(PAYMENT_CATEGORY_LABELS) as PaymentCategory[]).map(
  (k) => ({ value: k, label: PAYMENT_CATEGORY_LABELS[k] })
)

const STATUS_OPTIONS = (Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map(
  (k) => ({ value: k, label: PAYMENT_STATUS_LABELS[k] })
)

const PAYMENT_METHODS = ['PIX', 'Transferência (TED)', 'Cartão / Link', 'PayPal', 'Boleto']

interface PaymentFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  paymentToEdit?: Payment | null
}

export function PaymentFormModal({
  open,
  onClose,
  onSaved,
  paymentToEdit,
}: PaymentFormModalProps) {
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
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      description: '',
      category: 'paid_campaign',
      brand_id: '',
      campaign_id: '',
      amount: '',
      expected_date: getSaoPauloTodayISO(),
      received_date: '',
      payment_method: 'PIX',
      status: 'pending',
      amount_received: '',
      installments: '1',
      notes: '',
    },
  })

  const selectedBrandId = useWatch({ control, name: 'brand_id' })
  const selectedStatus = useWatch({ control, name: 'status' })
  const selectedInstallments = useWatch({ control, name: 'installments' })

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
    if (paymentToEdit) {
      reset({
        description: paymentToEdit.description,
        category: paymentToEdit.category,
        brand_id: paymentToEdit.brand_id ?? '',
        campaign_id: paymentToEdit.campaign_id ?? '',
        amount: moneyToInput(Number(paymentToEdit.amount)),
        expected_date: paymentToEdit.expected_date,
        received_date: paymentToEdit.received_date ?? '',
        payment_method: paymentToEdit.payment_method ?? '',
        status: paymentToEdit.status,
        amount_received: moneyToInput(Number(paymentToEdit.amount_received)),
        installments: '1',
        notes: paymentToEdit.notes ?? '',
      })
    } else {
      reset({
        description: '',
        category: 'paid_campaign',
        brand_id: '',
        campaign_id: '',
        amount: '',
        expected_date: getSaoPauloTodayISO(),
        received_date: '',
        payment_method: 'PIX',
        status: 'pending',
        amount_received: '',
        installments: '1',
        notes: '',
      })
    }
  }, [open, paymentToEdit, reset])

  const availableCampaigns = React.useMemo(() => {
    if (!selectedBrandId) return campaigns
    return campaigns.filter((c) => c.brand_id === selectedBrandId)
  }, [campaigns, selectedBrandId])

  const onSubmit = async (values: PaymentFormValues) => {
    if (!user) return
    try {
      const amount = parseMoney(values.amount)
      const receivedVal = parseMoney(values.amount_received)
      const installments = paymentToEdit ? 1 : Number(values.installments || '1')

      if (values.status === 'partially_received' && receivedVal >= amount) {
        toast.error(
          'Para recebimento parcial, o valor já recebido deve ser menor que o valor total.'
        )
        return
      }

      const payload = {
        description: values.description,
        category: values.category as PaymentCategory,
        brand_id: values.brand_id || null,
        campaign_id: values.campaign_id || null,
        amount,
        amount_received: receivedVal,
        expected_date: values.expected_date,
        received_date: values.received_date || null,
        payment_method: values.payment_method || null,
        status: values.status as PaymentStatus,
        installments,
        notes: values.notes,
      }

      if (paymentToEdit) {
        await updatePayment(user.id, paymentToEdit.id, payload)
        toast.success('Receita atualizada!')
      } else {
        await createPayment(user.id, payload)
        toast.success(
          installments > 1
            ? `${installments} parcelas cadastradas com sucesso!`
            : 'Receita cadastrada com sucesso!'
        )
      }
      onSaved()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar receita.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={paymentToEdit ? 'Editar receita' : 'Nova receita'}
      description="Registre cachês, sinais, comissões ou ganhos de afiliada. Permutas ficam separadas."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Descrição *"
              placeholder="Ex: Cachê Campanha Verão ou Sinal 50%"
              error={errors.description?.message}
              {...register('description')}
            />
          </div>

          <Select
            label="Tipo de receita *"
            options={CATEGORY_OPTIONS}
            {...register('category')}
          />

          <Input
            label="Forma de pagamento"
            list="creora-payment-methods"
            placeholder="PIX, TED, PayPal..."
            {...register('payment_method')}
          />
          <datalist id="creora-payment-methods">
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>

          <Select
            label="Marca (opcional)"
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
            label="Campanha (opcional)"
            options={[
              { value: '', label: 'Sem campanha vinculada' },
              ...availableCampaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
            {...register('campaign_id')}
          />

          <Input
            label="Valor total (R$) *"
            inputMode="decimal"
            placeholder="0,00"
            error={errors.amount?.message}
            {...register('amount')}
          />

          {!paymentToEdit && (
            <Select
              label="Parcelamento"
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: i === 0 ? 'À vista (1x)' : `${i + 1}x mensais`,
              }))}
              {...register('installments')}
            />
          )}

          <Input
            label={
              selectedInstallments !== '1' && !paymentToEdit
                ? 'Data da 1ª parcela *'
                : 'Data prevista *'
            }
            type="date"
            error={errors.expected_date?.message}
            {...register('expected_date')}
          />

          {(paymentToEdit || selectedInstallments === '1') && (
            <Select
              label="Status *"
              options={STATUS_OPTIONS}
              {...register('status')}
            />
          )}

          {(paymentToEdit || selectedInstallments === '1') &&
            (selectedStatus === 'received' ||
              selectedStatus === 'partially_received') && (
              <>
                <Input
                  label="Data recebida"
                  type="date"
                  {...register('received_date')}
                />
                {selectedStatus === 'partially_received' && (
                  <Input
                    label="Valor já recebido (R$)"
                    inputMode="decimal"
                    placeholder="0,00"
                    error={errors.amount_received?.message}
                    {...register('amount_received')}
                  />
                )}
              </>
            )}
        </div>

        <Textarea
          label="Observações"
          placeholder="Número da nota fiscal, prazo acordado, dados de cobrança..."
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
            {paymentToEdit ? 'Salvar alterações' : 'Salvar receita'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
