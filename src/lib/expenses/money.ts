// Amounts of the expenses: always whole cents (12,50 € = 1250), the same as
// the database, so sums never have rounding errors.
//
// Typed as people write them on an Italian keyboard: "12", "12,5", "12,50",
// "1.234,50", "1234.5", "€ 12". A dot followed by groups of three digits and no
// comma is a thousands separator ("1.234" = 1234 €); otherwise a single dot is
// the decimal separator ("12.5" = 12,50 €).

/** Same limits as the database: from 0,01 € to 1.000.000 €. */
export const AMOUNT_MAX_CENTS = 100_000_000

export type AmountError =
  'empty' | 'not_a_number' | 'not_positive' | 'too_large' | 'too_precise'

export type AmountResult =
  { ok: true; cents: number } | { ok: false; error: AmountError }

const AMOUNT_MESSAGES: Record<AmountError, string> = {
  empty: "Scrivi l'importo",
  not_a_number: 'Scrivi un importo, per esempio 12 o 12,50',
  not_positive: "L'importo deve essere più di zero",
  too_large: "L'importo può essere al massimo 1.000.000 €",
  too_precise: 'Al massimo 2 decimali (i centesimi)',
}

export function amountMessage(error: AmountError): string {
  return AMOUNT_MESSAGES[error]
}

/** Reads a typed amount into whole cents, without floating point. */
export function parseAmount(input: string): AmountResult {
  const text = input.replace(/€/g, '').replace(/\s/g, '')
  if (text === '') return { ok: false, error: 'empty' }
  if (text.startsWith('-')) return { ok: false, error: 'not_positive' }

  let whole: string
  let fraction: string
  if (text.includes(',')) {
    // Comma = decimals; dots before it can only be thousands separators
    const [left = '', right, ...rest] = text.split(',')
    if (rest.length > 0 || right === undefined) {
      return { ok: false, error: 'not_a_number' }
    }
    if (left.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(left)) {
      return { ok: false, error: 'not_a_number' }
    }
    whole = left.replace(/\./g, '')
    fraction = right
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    whole = text.replace(/\./g, '')
    fraction = ''
  } else {
    const [left = '', right = '', ...rest] = text.split('.')
    if (rest.length > 0) return { ok: false, error: 'not_a_number' }
    whole = left
    fraction = right
  }

  if (whole === '' && fraction === '')
    return { ok: false, error: 'not_a_number' }
  if (whole === '') whole = '0'
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) {
    return { ok: false, error: 'not_a_number' }
  }
  if (fraction.length > 2) return { ok: false, error: 'too_precise' }
  // Too many digits to be a valid amount anyway (avoids huge numbers)
  if (whole.replace(/^0+/, '').length > 7) {
    return { ok: false, error: 'too_large' }
  }

  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (cents <= 0) return { ok: false, error: 'not_positive' }
  if (cents > AMOUNT_MAX_CENTS) return { ok: false, error: 'too_large' }
  return { ok: true, cents }
}

/**
 * 123450 → "1.234,50 €" (always two decimals, like a receipt). Written by
 * hand: Intl does not group 4-digit numbers in Italian ("1234,50") and the
 * option to force it is missing on older iPhones.
 */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(cents))
  const whole = String(Math.trunc(abs / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '.',
  )
  const rest = String(abs % 100).padStart(2, '0')
  return `${sign}${whole},${rest} €`
}

/** The text to edit an amount: 1250 → "12,50", 1200 → "12". */
export function centsToInput(cents: number): string {
  const whole = Math.trunc(cents / 100)
  const rest = cents % 100
  return rest === 0
    ? String(whole)
    : `${whole},${String(rest).padStart(2, '0')}`
}
