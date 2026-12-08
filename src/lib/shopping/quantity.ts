// Quantities as people type them on an Italian keyboard: "1,5" or "1.5".
// Same limits as the database: greater than 0, at most 99999, 3 decimals.

export const QUANTITY_MAX = 99999

/** Units offered as suggestions; any other short text is accepted too. */
export const UNIT_SUGGESTIONS: readonly string[] = [
  'pz',
  'kg',
  'g',
  'l',
  'ml',
  'conf.',
]

export const UNIT_MAX_LENGTH = 15

export type QuantityResult =
  | { ok: true; value: number | null }
  | {
      ok: false
      error: 'not_a_number' | 'not_positive' | 'too_large' | 'too_precise'
    }

/** Reads a typed quantity. Empty means "no quantity" (null). */
export function parseQuantity(input: string): QuantityResult {
  const text = input.trim().replace(',', '.')
  if (text === '') return { ok: true, value: null }
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return {
      ok: false,
      error: /^-/.test(text) ? 'not_positive' : 'not_a_number',
    }
  }
  const decimals = text.split('.')[1]?.length ?? 0
  if (decimals > 3) return { ok: false, error: 'too_precise' }
  const value = Number(text)
  if (value <= 0) return { ok: false, error: 'not_positive' }
  if (value > QUANTITY_MAX) return { ok: false, error: 'too_large' }
  return { ok: true, value }
}

const formatter = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 })

/** 1.5 → "1,5"; 2 → "2"; null → "". */
export function formatQuantity(value: number | null): string {
  return value === null ? '' : formatter.format(value)
}

/** "2 kg", "3", "kg", or "" when there is nothing to show. */
export function formatAmount(
  quantity: number | null,
  unit: string | null,
): string {
  return [formatQuantity(quantity), unit ?? ''].filter(Boolean).join(' ')
}
