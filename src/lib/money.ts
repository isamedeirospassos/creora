/** Converte texto digitado ("1.500,50", "1500.5", "") em número. Retorna NaN se inválido. */
export function parseMoney(input: string | undefined | null): number {
  const raw = (input ?? '').trim().replace(/[R$\s]/g, '')
  if (raw === '') return 0
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return Number.NaN
  return Number(normalized)
}

export function isValidMoney(input: string | undefined | null): boolean {
  return !Number.isNaN(parseMoney(input))
}

export function moneyToInput(value: number | null | undefined): string {
  if (!value) return ''
  return String(value).replace('.', ',')
}
