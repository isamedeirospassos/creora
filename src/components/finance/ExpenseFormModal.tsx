import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { getSaoPauloTodayISO } from '@/lib/formatters'
import { moneyToInput, parseMoney } from '@/lib/money'
import { createExpense, updateExpense } from '@/services/financeService'
import {
  type Expense,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
} from '@/types/database'

const expenseSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Informe a descrição da despesa.')
    .max(140),
  category: z.enum([
    'equipment',
    'software',
    'transport',
    'lighting',
    'materials',
    'scenery',
    'accessories',
    'other',
  ]),
  amount: z
    .string()
    .refine(
      (v) => {
        const n = parseMoney(v)
        return !Number.isNaN(n) && n > 0
      },
      'Informe um valor maior que zero.'
    ),
  expense_date: z.string().min(1, 'Informe a data.'),
  payment_method: z.string().max(60).optional(),
  notes: z.string().max(1500).optional(),
})

type ExpenseFormValues = z.infer<typeof expenseSchema>

const EXPENSE_OPTIONS = (Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map(
  (k) => ({ value: k, label: EXPENSE_CATEGORY_LABELS[k] })
)

interface ExpenseFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (saved: Expense) => void
  expenseToEdit?: Expense | null
}

export function ExpenseFormModal({
  open,
  onClose,
  onSaved,
  expenseToEdit,
}: ExpenseFormModalProps) {
  const { user } = useAuth()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      description: '',
      category: 'equipment',
      amount: '',
      expense_date: getSaoPauloTodayISO(),
      payment_method: 'Cartão de crédito',
      notes: '',
    },
  })

  React.useEffect(() => {
    if (!open) return
    if (expenseToEdit) {
      reset({
        description: expenseToEdit.description,
        category: expenseToEdit.category,
        amount: moneyToInput(Number(expenseToEdit.amount)),
        expense_date: expenseToEdit.expense_date,
        payment_method: expenseToEdit.payment_method ?? '',
        notes: expenseToEdit.notes ?? '',
      })
    } else {
      reset({
        description: '',
        category: 'equipment',
        amount: '',
        expense_date: getSaoPauloTodayISO(),
        payment_method: 'Cartão de crédito',
        notes: '',
      })
    }
  }, [open, expenseToEdit, reset])

  const onSubmit = async (values: ExpenseFormValues) => {
    if (!user) return
    try {
      const payload = {
        description: values.description,
        category: values.category as ExpenseCategory,
        amount: parseMoney(values.amount),
        expense_date: values.expense_date,
        payment_method: values.payment_method,
        notes: values.notes,
      }

      const saved = expenseToEdit
        ? await updateExpense(user.id, expenseToEdit.id, payload)
        : await createExpense(user.id, payload)

      toast.success(
        expenseToEdit ? 'Despesa atualizada!' : 'Despesa registrada!'
      )
      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar despesa.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={expenseToEdit ? 'Editar despesa' : 'Nova despesa'}
      description="Registre investimentos em equipamentos, apps, iluminação, cenário e deslocamentos."
      maxWidthClassName="max-w-lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Descrição *"
          placeholder="Ex: Assinatura CapCut Pro ou Softbox"
          error={errors.description?.message}
          {...register('description')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Categoria *"
            options={EXPENSE_OPTIONS}
            {...register('category')}
          />
          <Input
            label="Valor (R$) *"
            inputMode="decimal"
            placeholder="0,00"
            error={errors.amount?.message}
            {...register('amount')}
          />
          <Input
            label="Data *"
            type="date"
            error={errors.expense_date?.message}
            {...register('expense_date')}
          />
          <Input
            label="Forma de pagamento"
            placeholder="Cartão, PIX, Débito..."
            {...register('payment_method')}
          />
        </div>

        <Textarea
          label="Observações"
          placeholder="Detalhes da compra, fornecedor ou garantia..."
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
            {expenseToEdit ? 'Salvar alterações' : 'Registrar despesa'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
