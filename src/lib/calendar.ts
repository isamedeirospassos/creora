import { CREORA_TIMEZONE } from '@/lib/formatters'

function parseISODateUTC(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
}

function toISODateUTC(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysISO(iso: string, deltaDays: number): string {
  const dt = parseISODateUTC(iso)
  dt.setUTCDate(dt.getUTCDate() + deltaDays)
  return toISODateUTC(dt)
}

export function addMonthsISO(iso: string, deltaMonths: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const targetFirst = new Date(Date.UTC(y, m - 1 + deltaMonths, 1, 12, 0, 0))
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0, 12, 0, 0)
  ).getUTCDate()
  const clampedDay = Math.min(d, lastDayOfTargetMonth)
  targetFirst.setUTCDate(clampedDay)
  return toISODateUTC(targetFirst)
}

export interface MonthCell {
  iso: string
  dayNum: number
  isCurrentMonth: boolean
}

export function getMonthGrid(anchorIso: string): MonthCell[] {
  const [y, m] = anchorIso.slice(0, 10).split('-').map(Number)
  const firstOfMonth = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0))
  const startWeekday = firstOfMonth.getUTCDay() // 0 (Dom) .. 6 (Sáb)

  const gridStart = new Date(firstOfMonth)
  gridStart.setUTCDate(firstOfMonth.getUTCDate() - startWeekday)

  const lastOfMonth = new Date(Date.UTC(y, m, 0, 12, 0, 0))
  const endWeekday = lastOfMonth.getUTCDay()
  const totalCells = startWeekday + lastOfMonth.getUTCDate() + (6 - endWeekday)

  const cells: MonthCell[] = []
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(gridStart)
    dt.setUTCDate(gridStart.getUTCDate() + i)
    const iso = toISODateUTC(dt)
    cells.push({
      iso,
      dayNum: dt.getUTCDate(),
      isCurrentMonth: dt.getUTCMonth() === m - 1,
    })
  }
  return cells
}

export interface WeekDayItem {
  iso: string
  weekdayShort: string
  weekdayLong: string
  dayNum: string
}

export function getWeekDays(anchorIso: string): WeekDayItem[] {
  const dt = parseISODateUTC(anchorIso)
  const weekday = dt.getUTCDay() // 0 (Dom) .. 6 (Sáb)
  const sunday = new Date(dt)
  sunday.setUTCDate(dt.getUTCDate() - weekday)

  const days: WeekDayItem[] = []
  for (let i = 0; i < 7; i++) {
    const cur = new Date(sunday)
    cur.setUTCDate(sunday.getUTCDate() + i)
    const iso = toISODateUTC(cur)
    const weekdayShort = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'UTC',
      weekday: 'short',
    })
      .format(cur)
      .replace('.', '')
    const weekdayLong = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'UTC',
      weekday: 'long',
    }).format(cur)

    days.push({
      iso,
      weekdayShort: weekdayShort.charAt(0).toUpperCase() + weekdayShort.slice(1),
      weekdayLong: weekdayLong.charAt(0).toUpperCase() + weekdayLong.slice(1),
      dayNum: iso.slice(8, 10),
    })
  }
  return days
}

export function formatMonthYearTitle(anchorIso: string): string {
  const dt = parseISODateUTC(anchorIso)
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(dt)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

export function formatDayFullTitle(anchorIso: string): string {
  const dt = parseISODateUTC(anchorIso)
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

export function formatWeekRangeTitle(anchorIso: string): string {
  const week = getWeekDays(anchorIso)
  const start = parseISODateUTC(week[0].iso)
  const end = parseISODateUTC(week[6].iso)

  const startLabel = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
  })
    .format(start)
    .replace('.', '')

  const endLabel = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(end)
    .replace('.', '')

  return `${startLabel} – ${endLabel}`
}

export function formatTimeRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined
): string {
  const start = startTime ? startTime.slice(0, 5) : ''
  const end = endTime ? endTime.slice(0, 5) : ''
  if (start && end) return `${start} – ${end}`
  if (start) return start
  return 'Dia inteiro'
}

export function getSaoPauloHourMinute(): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CREORA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return { hour, minute }
}
