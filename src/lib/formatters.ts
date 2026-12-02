/**
 * Utilitários de formatação com fuso horário oficial America/Sao_Paulo
 * e moeda BRL para toda a plataforma CREORA.
 */

export const CREORA_TIMEZONE = 'America/Sao_Paulo'

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(value: number | string | null | undefined): string {
  const numeric = typeof value === 'string' ? Number(value) : (value ?? 0)
  if (Number.isNaN(numeric)) return 'R$ 0,00'
  return currencyFormatter.format(numeric)
}

/**
 * Formata datas ISO completas (TIMESTAMPTZ) ou datas YYYY-MM-DD (DATE)
 * sempre respeitando America/Sao_Paulo sem deslocamento indevido de dia em colunas DATE.
 */
export function formatDate(
  dateInput: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '—'

  // Tratamento seguro para colunas DATE puras ("YYYY-MM-DD") para evitar shift de UTC
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [year, month, day] = dateInput.split('-').map(Number)
    const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'UTC',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...options,
    }).format(utcMidday)
  }

  const parsed = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(parsed.getTime())) return '—'

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: CREORA_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...options,
  }).format(parsed)
}

export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—'
  const parsed = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(parsed.getTime())) return '—'

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: CREORA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed)
}

export function getSaoPauloTodayISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CREORA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const year = parts.find((p) => p.type === 'year')?.value
  const month = parts.find((p) => p.type === 'month')?.value
  const day = parts.find((p) => p.type === 'day')?.value
  return `${year}-${month}-${day}`
}

export function diffDaysFromToday(targetDateStr: string | null | undefined): number | null {
  if (!targetDateStr) return null
  const todayISO = getSaoPauloTodayISO()
  const dateOnly = targetDateStr.slice(0, 10)
  const [ty, tm, td] = todayISO.split('-').map(Number)
  const [dy, dm, dd] = dateOnly.split('-').map(Number)
  const todayMs = Date.UTC(ty, tm - 1, td)
  const targetMs = Date.UTC(dy, dm - 1, dd)
  return Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24))
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'CR'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
