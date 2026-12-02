import { addMonthsISO } from '@/lib/calendar'
import { CREORA_TIMEZONE, getSaoPauloTodayISO } from '@/lib/formatters'
import { getSupabase } from '@/lib/supabase'
import {
  type Campaign,
  type Expense,
  type ExpenseCategory,
  PARTNERSHIP_LABELS,
  type PartnershipType,
  type Payment,
  type PaymentCategory,
  type PaymentStatus,
  type PaymentTransaction,
} from '@/types/database'

export interface PaymentInput {
  category: PaymentCategory
  description: string
  brand_id?: string | null
  campaign_id?: string | null
  amount: number
  amount_received?: number
  expected_date: string
  received_date?: string | null
  payment_method?: string | null
  status: PaymentStatus
  notes?: string | null
  installments?: number
}

export interface PartialReceiptInput {
  amount: number
  paid_at: string
  payment_method?: string | null
  notes?: string | null
}

export interface ExpenseInput {
  category: ExpenseCategory
  description: string
  amount: number
  expense_date: string
  payment_method?: string | null
  notes?: string | null
}

export type FinancePeriodPreset =
  | 'current_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'current_year'
  | 'all'

export interface FinanceMetrics {
  monthlyRevenueReceived: number
  totalReceived: number
  totalReceivable: number
  totalExpenses: number
  operatingResult: number
  totalBarterEstimated: number
  revenueByBrand: Array<{ name: string; total: number }>
  revenueByPartnership: Array<{ name: string; total: number }>
  monthlyComparison: Array<{
    monthKey: string
    monthLabel: string
    recebido: number
    aReceber: number
    despesas: number
  }>
}

function clean(value?: string | null): string | null {
  const v = value?.trim()
  return v ? v : null
}

export function resolvePeriodRange(
  preset: FinancePeriodPreset,
  todayISO: string
): { start: string | null; end: string | null } {
  if (preset === 'all') return { start: null, end: null }
  const [y, m] = todayISO.split('-').map(Number)

  if (preset === 'current_month') {
    const start = `${y}-${String(m).padStart(2, '0')}-01`
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    return { start, end }
  }

  if (preset === 'current_year') {
    return { start: `${y}-01-01`, end: `${y}-12-31` }
  }

  const monthsBack = preset === 'last_3_months' ? 2 : 5
  const startDt = new Date(Date.UTC(y, m - 1 - monthsBack, 1, 12, 0, 0))
  const start = `${startDt.getUTCFullYear()}-${String(startDt.getUTCMonth() + 1).padStart(2, '0')}-01`
  return { start, end: null }
}

function isInRange(
  dateStr: string | null | undefined,
  range: { start: string | null; end: string | null }
): boolean {
  if (!dateStr) return false
  const d = dateStr.slice(0, 10)
  if (range.start && d < range.start) return false
  if (range.end && d > range.end) return false
  return true
}

/**
 * Calcula todos os indicadores financeiros reais.
 * Regra crítica: valores de permuta NUNCA são somados ao dinheiro efetivamente recebido ou a receber.
 */
export function computeFinanceMetrics(params: {
  payments: Payment[]
  expenses: Expense[]
  campaigns: Array<Pick<Campaign, 'id' | 'partnership_type' | 'barter_value' | 'status' | 'start_date' | 'due_date' | 'created_at'>>
  period: FinancePeriodPreset
  todayISO?: string
}): FinanceMetrics {
  const todayISO = params.todayISO ?? getSaoPauloTodayISO()
  const currentMonthPrefix = todayISO.slice(0, 7)
  const range = resolvePeriodRange(params.period, todayISO)

  let monthlyRevenueReceived = 0
  let totalReceived = 0
  let totalReceivable = 0
  let totalExpenses = 0
  let totalBarterEstimated = 0

  const brandTotals = new Map<string, number>()
  const partnershipTotals = new Map<string, number>()

  for (const p of params.payments) {
    const amount = Number(p.amount ?? 0)
    const receivedVal =
      p.status === 'received'
        ? Number(p.amount_received || p.amount || 0)
        : Number(p.amount_received ?? 0)
    const remaining = Math.max(0, amount - receivedVal)
    const effectiveReceivedDate = p.received_date ?? p.expected_date

    if (receivedVal > 0 && effectiveReceivedDate.slice(0, 7) === currentMonthPrefix) {
      monthlyRevenueReceived += receivedVal
    }

    if (receivedVal > 0 && isInRange(effectiveReceivedDate, range)) {
      totalReceived += receivedVal
      const brandLabel = p.brands?.name || 'Sem marca vinculada'
      brandTotals.set(brandLabel, (brandTotals.get(brandLabel) ?? 0) + receivedVal)

      const partnershipKey: PartnershipType | 'other' =
        p.campaigns?.partnership_type ??
        (p.category === 'affiliate'
          ? 'affiliate'
          : p.category === 'other'
            ? 'other'
            : 'paid')
      const pLabel =
        partnershipKey === 'other'
          ? 'Outras receitas'
          : PARTNERSHIP_LABELS[partnershipKey]
      partnershipTotals.set(
        pLabel,
        (partnershipTotals.get(pLabel) ?? 0) + receivedVal
      )
    }

    if (p.status !== 'received' && remaining > 0 && isInRange(p.expected_date, range)) {
      totalReceivable += remaining
    }
  }

  for (const exp of params.expenses) {
    if (isInRange(exp.expense_date, range)) {
      totalExpenses += Number(exp.amount ?? 0)
    }
  }

  // Permutas contabilizadas estritamente à parte
  for (const c of params.campaigns) {
    if (c.status === 'cancelled') continue
    const barter = Number(c.barter_value ?? 0)
    if (barter <= 0) continue
    const refDate = c.due_date ?? c.start_date ?? c.created_at.slice(0, 10)
    if (isInRange(refDate, range)) {
      totalBarterEstimated += barter
    }
  }

  // Comparação entre os últimos 6 meses
  const [cy, cm] = todayISO.split('-').map(Number)
  const monthBuckets = new Map<
    string,
    { monthKey: string; monthLabel: string; recebido: number; aReceber: number; despesas: number }
  >()
  for (let offset = 5; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(cy, cm - 1 - offset, 15, 12, 0, 0))
    const key = new Intl.DateTimeFormat('en-CA', {
      timeZone: CREORA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
    }).format(dt)
    const rawLabel = new Intl.DateTimeFormat('pt-BR', {
      timeZone: CREORA_TIMEZONE,
      month: 'short',
    })
      .format(dt)
      .replace('.', '')
    monthBuckets.set(key, {
      monthKey: key,
      monthLabel: rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1),
      recebido: 0,
      aReceber: 0,
      despesas: 0,
    })
  }

  for (const p of params.payments) {
    const amount = Number(p.amount ?? 0)
    const receivedVal =
      p.status === 'received'
        ? Number(p.amount_received || p.amount || 0)
        : Number(p.amount_received ?? 0)
    const remaining = Math.max(0, amount - receivedVal)
    const recMonth = (p.received_date ?? p.expected_date).slice(0, 7)
    const expMonth = p.expected_date.slice(0, 7)

    if (receivedVal > 0 && monthBuckets.has(recMonth)) {
      monthBuckets.get(recMonth)!.recebido += receivedVal
    }
    if (p.status !== 'received' && remaining > 0 && monthBuckets.has(expMonth)) {
      monthBuckets.get(expMonth)!.aReceber += remaining
    }
  }

  for (const exp of params.expenses) {
    const expMonth = exp.expense_date.slice(0, 7)
    if (monthBuckets.has(expMonth)) {
      monthBuckets.get(expMonth)!.despesas += Number(exp.amount ?? 0)
    }
  }

  const revenueByBrand = Array.from(brandTotals, ([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)

  const revenueByPartnership = Array.from(partnershipTotals, ([name, total]) => ({
    name,
    total,
  })).sort((a, b) => b.total - a.total)

  return {
    monthlyRevenueReceived,
    totalReceived,
    totalReceivable,
    totalExpenses,
    operatingResult: totalReceived - totalExpenses,
    totalBarterEstimated,
    revenueByBrand,
    revenueByPartnership,
    monthlyComparison: Array.from(monthBuckets.values()),
  }
}

export async function listPayments(): Promise<Payment[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('payments')
    .select('*, brands(id, name), campaigns(id, name, partnership_type)')
    .order('expected_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar receitas: ${error.message}`)
  return (data ?? []) as Payment[]
}

export async function createPayment(
  userId: string,
  input: PaymentInput
): Promise<Payment[]> {
  const supabase = getSupabase()
  const totalInstallments = Math.max(1, Math.min(24, input.installments ?? 1))

  if (totalInstallments === 1) {
    const receivedVal =
      input.status === 'received'
        ? input.amount
        : Math.min(input.amount, input.amount_received ?? 0)

    const { data, error } = await supabase
      .from('payments')
      .insert({
        user_id: userId,
        brand_id: clean(input.brand_id),
        campaign_id: clean(input.campaign_id),
        category: input.category,
        description: input.description.trim(),
        amount: input.amount,
        amount_received: receivedVal,
        expected_date: input.expected_date,
        received_date:
          input.status === 'received'
            ? clean(input.received_date) ?? getSaoPauloTodayISO()
            : clean(input.received_date),
        payment_method: clean(input.payment_method),
        installment_number: 1,
        total_installments: 1,
        status: input.status,
        notes: clean(input.notes),
      })
      .select('*, brands(id, name), campaigns(id, name, partnership_type)')
      .single()

    if (error) throw new Error(`Erro ao cadastrar receita: ${error.message}`)
    return [data as Payment]
  }

  // Pagamento parcelado: divide valor com precisão em centavos (última parcela absorve eventual diferença de 1 centavo)
  const totalCents = Math.round(input.amount * 100)
  const baseCents = Math.floor(totalCents / totalInstallments)
  const remainderCents = totalCents - baseCents * totalInstallments

  const rows = Array.from({ length: totalInstallments }, (_, idx) => {
    const cents = idx === totalInstallments - 1 ? baseCents + remainderCents : baseCents
    const installmentNum = idx + 1
    return {
      user_id: userId,
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      category: input.category,
      description: `${input.description.trim()} (${installmentNum}/${totalInstallments})`,
      amount: Number((cents / 100).toFixed(2)),
      amount_received: 0,
      expected_date: addMonthsISO(input.expected_date, idx),
      received_date: null,
      payment_method: clean(input.payment_method),
      installment_number: installmentNum,
      total_installments: totalInstallments,
      status: 'pending' as const,
      notes: clean(input.notes),
    }
  })

  const { data, error } = await supabase
    .from('payments')
    .insert(rows)
    .select('*, brands(id, name), campaigns(id, name, partnership_type)')

  if (error) throw new Error(`Erro ao cadastrar parcelas: ${error.message}`)
  return (data ?? []) as Payment[]
}

export async function updatePayment(
  userId: string,
  paymentId: string,
  input: PaymentInput
): Promise<Payment> {
  const supabase = getSupabase()
  const receivedVal =
    input.status === 'received'
      ? input.amount
      : Math.min(input.amount, input.amount_received ?? 0)

  const { data, error } = await supabase
    .from('payments')
    .update({
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      category: input.category,
      description: input.description.trim(),
      amount: input.amount,
      amount_received: receivedVal,
      expected_date: input.expected_date,
      received_date:
        input.status === 'received'
          ? clean(input.received_date) ?? getSaoPauloTodayISO()
          : clean(input.received_date),
      payment_method: clean(input.payment_method),
      status: input.status,
      notes: clean(input.notes),
    })
    .eq('id', paymentId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name, partnership_type)')
    .single()

  if (error) throw new Error(`Erro ao atualizar receita: ${error.message}`)
  return data as Payment
}

export async function deletePayment(userId: string, paymentId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('payments')
    .delete()
    .eq('id', paymentId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir receita: ${error.message}`)
}

export async function listPaymentTransactions(
  paymentId: string
): Promise<PaymentTransaction[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('payment_transactions')
    .select('*')
    .eq('payment_id', paymentId)
    .order('paid_at', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar histórico de recebimentos: ${error.message}`)
  return (data ?? []) as PaymentTransaction[]
}

export async function registerPartialReceipt(
  userId: string,
  payment: Payment,
  receipt: PartialReceiptInput
): Promise<Payment> {
  const supabase = getSupabase()

  const { error: txError } = await supabase.from('payment_transactions').insert({
    user_id: userId,
    payment_id: payment.id,
    amount: receipt.amount,
    paid_at: receipt.paid_at,
    payment_method: clean(receipt.payment_method),
    notes: clean(receipt.notes),
  })

  if (txError) {
    throw new Error(`Erro ao registrar recebimento: ${txError.message}`)
  }

  const totalAmount = Number(payment.amount)
  const newReceived = Math.min(
    totalAmount,
    Number((Number(payment.amount_received ?? 0) + receipt.amount).toFixed(2))
  )
  const isFullyReceived = newReceived >= totalAmount - 0.009
  const nextStatus: PaymentStatus = isFullyReceived
    ? 'received'
    : 'partially_received'

  const { data: updated, error: updateError } = await supabase
    .from('payments')
    .update({
      amount_received: isFullyReceived ? totalAmount : newReceived,
      status: nextStatus,
      received_date: receipt.paid_at,
      payment_method: clean(receipt.payment_method) ?? payment.payment_method,
    })
    .eq('id', payment.id)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name, partnership_type)')
    .single()

  if (updateError) {
    throw new Error(`Erro ao atualizar saldo do pagamento: ${updateError.message}`)
  }

  return updated as Payment
}

// ============================================================================
// DESPESAS
// ============================================================================

export async function listExpenses(): Promise<Expense[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar despesas: ${error.message}`)
  return (data ?? []) as Expense[]
}

export async function createExpense(
  userId: string,
  input: ExpenseInput
): Promise<Expense> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      user_id: userId,
      category: input.category,
      description: input.description.trim(),
      amount: input.amount,
      expense_date: input.expense_date,
      payment_method: clean(input.payment_method),
      notes: clean(input.notes),
    })
    .select('*')
    .single()

  if (error) throw new Error(`Erro ao registrar despesa: ${error.message}`)
  return data as Expense
}

export async function updateExpense(
  userId: string,
  expenseId: string,
  input: ExpenseInput
): Promise<Expense> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('expenses')
    .update({
      category: input.category,
      description: input.description.trim(),
      amount: input.amount,
      expense_date: input.expense_date,
      payment_method: clean(input.payment_method),
      notes: clean(input.notes),
    })
    .eq('id', expenseId)
    .eq('user_id', userId)
    .select('*')
    .single()

  if (error) throw new Error(`Erro ao atualizar despesa: ${error.message}`)
  return data as Expense
}

export async function deleteExpense(userId: string, expenseId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir despesa: ${error.message}`)
}
