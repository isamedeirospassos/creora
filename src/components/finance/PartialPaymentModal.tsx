import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { formatCurrency, formatDate, getSaoPauloTodayISO } from '@/lib/formatters'
import { moneyToInput, parseMoney } from '@/lib/money'
import {
  listPaymentTransactions,
  registerPartialReceipt,
} from '@/services/financeService'
import type { Payment, PaymentTransaction } from '@/types/database'

const receiptSchema = z.object({
  amount: z
    .string()
    .refine(
      (v) => {
        const n = parseMoney(v)
        return !Number.isNaN(n) && n > 0
      },
      'Informe um valor válido maior que zero.'
    ),
  paid_at: z.string().min(1, 'Informe a data do recebimento.'),
  payment_method: z.string().max(60).optional(),
  notes: z.string().max(500).optional(),
})

type ReceiptFormValues = z.infer<typeof receiptSchema>

interface PartialPaymentModalProps {
  payment: Payment | null
  onClose: () => void
  onUpdated: (updated: Payment) => void
}

export function PartialPaymentModal({
  payment,
  onClose,
  onUpdated,
}: PartialPaymentModalProps) {
  const { user } = useAuth()
  const [transactions, setTransactions] = React.useState<PaymentTransaction[]>([])
  const [loadingTx, setLoadingTx] = React.useState(false)

  const remaining = payment
    ? Math.max(0, Number(payment.amount) - Number(payment.amount_received ?? 0))
    : 0

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReceiptFormValues>({
    resolver: zodResolver(receiptSchema),
    defaultValues: {
      amount: '',
      paid_at: getSaoPauloTodayISO(),
      payment_method: 'PIX',
      notes: '',
    },
  })

  React.useEffect(() => {
    if (!payment) return
    const rem = Math.max(
      0,
      Number(payment.amount) - Number(payment.amount_received ?? 0)
    )
    reset({
      amount: moneyToInput(rem),
      paid_at: getSaoPauloTodayISO(),
      payment_method: payment.payment_method ?? 'PIX',
      notes: '',
    })

    let active = true
    setLoadingTx(true)
    listPaymentTransactions(payment.id)
      .then((list) => {
        if (active) setTransactions(list)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingTx(false)
      })

    return () => {
      active = false
    }
  }, [payment, reset])

  const onSubmit = async (values: ReceiptFormValues) => {
    if (!user || !payment) return
    const val = parseMoney(values.amount)
    if (val > remaining + 0.01) {
      toast.error(
        `O valor informado (${formatCurrency(val)}) é maior que o saldo restante (${formatCurrency(remaining)}).`
      )
      return
    }
    try {
      const updated = await registerPartialReceipt(user.id, payment, {
        amount: val,
        paid_at: values.paid_at,
        payment_method: values.payment_method,
        notes: values.notes,
      })
      toast.success(
        updated.status === 'received'
          ? 'Pagamento quitado integralmente!'
          : 'Recebimento parcial registrado!'
      )
      onUpdated(updated)
      onClose()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao registrar recebimento.'
      )
    }
  }

  return (
    <Modal
      open={Boolean(payment)}
      onClose={onClose}
      title="Registrar recebimento"
      description={payment?.description}
      maxWidthClassName="max-w-lg"
    >
      {payment && (
        <div className="space-y-5">
          {/* Resumo do saldo */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-creora-border bg-creora-bg/70 p-3 text-center">
            <div>
              <p className="text-[11px] text-creora-muted">Total</p>
              <p className="font-heading text-sm font-semibold text-creora-text">
                {formatCurrency(payment.amount)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-creora-muted">Já recebido</p>
              <p className="font-heading text-sm font-semibold text-status-success-text">
                {formatCurrency(payment.amount_received)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-creora-muted">Saldo restante</p>
              <p className="font-heading text-sm font-semibold text-creora-purple">
                {formatCurrency(remaining)}
              </p>
            </div>
          </div>

          {remaining > 0 && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Valor recebido agora (R$) *"
                  inputMode="decimal"
                  error={errors.amount?.message}
                  {...register('amount')}
                />
                <Input
                  label="Data do recebimento *"
                  type="date"
                  error={errors.paid_at?.message}
                  {...register('paid_at')}
                />
                <Input
                  label="Forma de pagamento"
                  placeholder="PIX, TED..."
                  {...register('payment_method')}
                />
                <Input
                  label="Observação"
                  placeholder="Ex: Sinal 50%"
                  {...register('notes')}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmitting}>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar recebimento
                </Button>
              </div>
            </form>
          )}

          {/* Histórico de baixas parciais */}
          <div className="border-t border-creora-border pt-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-creora-muted">
              Histórico de transações desta receita
            </p>
            {loadingTx ? (
              <div className="flex justify-center py-3">
                <Spinner className="h-4 w-4" />
              </div>
            ) : transactions.length === 0 ? (
              <p className="text-xs text-creora-muted">
                Nenhum recebimento parcial registrado ainda.
              </p>
            ) : (
              <div className="max-h-40 divide-y divide-creora-border overflow-y-auto rounded-xl border border-creora-border bg-white px-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-status-success-text">
                        +{formatCurrency(tx.amount)}
                      </p>
                      <p className="text-creora-muted">
                        {tx.payment_method || 'Sem forma informada'}
                        {tx.notes ? ` • ${tx.notes}` : ''}
                      </p>
                    </div>
                    <span className="text-creora-muted">
                      {formatDate(tx.paid_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
