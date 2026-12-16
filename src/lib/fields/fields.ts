// Custom fields (CLAUDE.md 5.2): defined on a calendar (shown in its events)
// or on a list (shown in its items). The values live in the custom_fields
// column, keyed by the field's stable key:
//
//   text, long_text, link, single_choice → string
//   number → number          date → 'YYYY-MM-DD'
//   boolean → true / false   multi_choice → string[]
//
// Values are never trusted when read: one that does not match its field
// (e.g. a choice removed later) is simply not shown. Unknown keys (a field
// deleted, an event moved to another calendar) are dropped at the next save.
// Photo and attachment fields arrive with Fase 6.

import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { shortDate } from '@/lib/recurrence/describe.ts'
import { z } from '@/lib/zod.ts'

export const FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'boolean',
  'single_choice',
  'multi_choice',
  'link',
] as const

export type FieldType = (typeof FIELD_TYPES)[number]

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Testo breve',
  long_text: 'Testo lungo',
  number: 'Numero',
  date: 'Data',
  boolean: 'Sì / no',
  single_choice: 'Scelta singola',
  multi_choice: 'Scelta multipla',
  link: 'Link',
}

/** Most fields of one calendar or list. */
export const MAX_FIELDS = 30
export const FIELD_LABEL_MAX_LENGTH = 40
export const MAX_CHOICES = 50
export const CHOICE_MAX_LENGTH = 40
export const FIELD_UNIT_MAX_LENGTH = 10
export const TEXT_VALUE_MAX_LENGTH = 200
export const LONG_TEXT_VALUE_MAX_LENGTH = 2000
export const LINK_MAX_LENGTH = 500
/** Largest number, either sign. */
export const NUMBER_VALUE_MAX = 999_999_999

export const FIELD_KEY_PATTERN = /^[a-z0-9_]{1,40}$/

export const fieldOptionsSchema = z.object({
  /** single_choice and multi_choice */
  choices: z
    .array(z.string().trim().min(1).max(CHOICE_MAX_LENGTH))
    .min(1)
    .max(MAX_CHOICES)
    .optional(),
  /** number, e.g. "€", "km" */
  unit: z.string().trim().min(1).max(FIELD_UNIT_MAX_LENGTH).optional(),
})

export type FieldOptions = z.infer<typeof fieldOptionsSchema>

/** A field without its id: what templates keep and what the editor makes. */
export const fieldSpecSchema = z
  .object({
    key: z.string().regex(FIELD_KEY_PATTERN),
    label: z.string().trim().min(1).max(FIELD_LABEL_MAX_LENGTH),
    type: z.enum(FIELD_TYPES),
    options: fieldOptionsSchema,
    required: z.boolean(),
  })
  .refine(
    (spec) =>
      !isChoiceType(spec.type) || (spec.options.choices?.length ?? 0) > 0,
    { error: 'choices_required' },
  )

export type FieldSpec = z.infer<typeof fieldSpecSchema>

export type FieldValue = string | number | boolean | string[]
export type FieldValues = Record<string, FieldValue>

export function isChoiceType(type: FieldType): boolean {
  return type === 'single_choice' || type === 'multi_choice'
}

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/**
 * A new key from the label, e.g. "Note sull'intervento" → "note_sull_intervento",
 * different from the keys already used by the same calendar or list.
 */
export function newFieldKey(label: string, taken: readonly string[]): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30)
      .replace(/_+$/, '') || 'campo'
  const used = new Set(taken)
  if (!used.has(base)) return base
  for (let n = 2; ; n++) {
    const key = `${base}_${n}`
    if (!used.has(key)) return key
  }
}

// ---------------------------------------------------------------------------
// Values: reading (tolerant) and checking (strict)
// ---------------------------------------------------------------------------

/** The value of one field, or undefined if it does not match the field. */
export function readValue(
  spec: Pick<FieldSpec, 'type' | 'options'>,
  value: unknown,
): FieldValue | undefined {
  switch (spec.type) {
    case 'text':
      return typeof value === 'string' &&
        value.trim() !== '' &&
        value.length <= TEXT_VALUE_MAX_LENGTH
        ? value
        : undefined
    case 'long_text':
      return typeof value === 'string' &&
        value.trim() !== '' &&
        value.length <= LONG_TEXT_VALUE_MAX_LENGTH
        ? value
        : undefined
    case 'link':
      return typeof value === 'string' && safeLink(value) !== null
        ? value
        : undefined
    case 'number':
      return typeof value === 'number' &&
        Number.isFinite(value) &&
        Math.abs(value) <= NUMBER_VALUE_MAX
        ? value
        : undefined
    case 'date':
      return typeof value === 'string' && isLocalDate(value) ? value : undefined
    case 'boolean':
      return typeof value === 'boolean' ? value : undefined
    case 'single_choice':
      return typeof value === 'string' &&
        (spec.options.choices ?? []).includes(value)
        ? value
        : undefined
    case 'multi_choice': {
      if (!Array.isArray(value)) return undefined
      const choices = spec.options.choices ?? []
      const kept = choices.filter((choice) => value.includes(choice))
      return kept.length > 0 ? kept : undefined
    }
  }
}

/** The values that match their fields, in the order of the fields. */
export function readValues(
  specs: readonly Pick<FieldSpec, 'key' | 'type' | 'options'>[],
  raw: unknown,
): FieldValues {
  const result: FieldValues = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return result
  }
  const source = raw as Record<string, unknown>
  for (const spec of specs) {
    if (!Object.hasOwn(source, spec.key)) continue
    const value = readValue(spec, source[spec.key])
    if (value !== undefined) result[spec.key] = value
  }
  return result
}

/**
 * True when two sets of values are the same, whatever the order of the keys
 * (the database keeps them in its own order).
 */
export function sameValues(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>,
): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every(
    (key) => JSON.stringify(a[key]) === JSON.stringify(b[key]),
  )
}

// ---------------------------------------------------------------------------
// Form inputs: what the person types or chooses
// ---------------------------------------------------------------------------

/** text-like fields and number/date: the text typed; boolean: checked; multi: chosen. */
export type FieldInput = string | boolean | string[]
export type FieldInputs = Record<string, FieldInput>

const numberFormatter = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 3,
})

/** Amounts in euro with decimals always show cents: 12.5 → "12,50". */
const centsFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 1234.5 → "1234,5" (no thousands separator: easy to edit). */
function numberToInput(value: number): string {
  return String(value).replace('.', ',')
}

export function inputFromValue(
  spec: Pick<FieldSpec, 'type'>,
  value: FieldValue | undefined,
): FieldInput {
  switch (spec.type) {
    case 'boolean':
      return value === true
    case 'multi_choice':
      return Array.isArray(value) ? value : []
    case 'number':
      return typeof value === 'number' ? numberToInput(value) : ''
    default:
      return typeof value === 'string' ? value : ''
  }
}

/** Inputs for a form, from the values already saved. */
export function inputsFromValues(
  specs: readonly Pick<FieldSpec, 'key' | 'type' | 'options'>[],
  raw: unknown,
): FieldInputs {
  const values = readValues(specs, raw)
  return Object.fromEntries(
    specs.map((spec) => [spec.key, inputFromValue(spec, values[spec.key])]),
  )
}

/** Reads a typed number: "1,5", "-3", "1200". */
export function parseNumberInput(
  text: string,
): { ok: true; value: number } | { ok: false; error: string } {
  const clean = text.trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(clean)) {
    return { ok: false, error: 'Scrivi un numero, per esempio 12 o 12,50' }
  }
  if ((clean.split('.')[1]?.length ?? 0) > 3) {
    return { ok: false, error: 'Al massimo 3 decimali' }
  }
  const value = Number(clean)
  if (!Number.isFinite(value) || Math.abs(value) > NUMBER_VALUE_MAX) {
    return { ok: false, error: 'Numero troppo grande' }
  }
  return { ok: true, value }
}

export type FieldsParseResult =
  | { ok: true; values: FieldValues }
  | { ok: false; errors: Record<string, string> }

/**
 * Checks the inputs against the fields: the values to save (empty fields are
 * left out) or one Italian message per wrong field (keyed by the field's key).
 */
export function parseFieldInputs(
  specs: readonly FieldSpec[],
  inputs: FieldInputs,
): FieldsParseResult {
  const values: FieldValues = {}
  const errors: Record<string, string> = {}
  for (const spec of specs) {
    const input = inputs[spec.key] ?? inputFromValue(spec, undefined)
    const result = parseOne(spec, input)
    if ('error' in result) errors[spec.key] = result.error
    else if (result.value !== undefined) values[spec.key] = result.value
    else if (spec.required) {
      errors[spec.key] =
        spec.type === 'multi_choice' || spec.type === 'single_choice'
          ? 'Scegli un valore'
          : 'Campo obbligatorio'
    }
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, values }
}

function parseOne(
  spec: FieldSpec,
  input: FieldInput,
): { value: FieldValue | undefined } | { error: string } {
  const text = typeof input === 'string' ? input.trim() : ''
  switch (spec.type) {
    case 'boolean':
      // An unchecked box is "no": a value too, but only saved when required
      if (input === true) return { value: true }
      return { value: spec.required ? false : undefined }
    case 'multi_choice': {
      const chosen = Array.isArray(input) ? input : []
      const kept = (spec.options.choices ?? []).filter((c) =>
        chosen.includes(c),
      )
      return { value: kept.length > 0 ? kept : undefined }
    }
    case 'single_choice':
      if (text === '') return { value: undefined }
      return (spec.options.choices ?? []).includes(text)
        ? { value: text }
        : { error: 'Scegli un valore' }
    case 'text':
      if (text === '') return { value: undefined }
      return text.length > TEXT_VALUE_MAX_LENGTH
        ? { error: `Al massimo ${TEXT_VALUE_MAX_LENGTH} caratteri` }
        : { value: text }
    case 'long_text':
      if (text === '') return { value: undefined }
      return text.length > LONG_TEXT_VALUE_MAX_LENGTH
        ? { error: `Al massimo ${LONG_TEXT_VALUE_MAX_LENGTH} caratteri` }
        : { value: text }
    case 'link':
      if (text === '') return { value: undefined }
      if (text.length > LINK_MAX_LENGTH) {
        return { error: `Al massimo ${LINK_MAX_LENGTH} caratteri` }
      }
      return safeLink(text) === null
        ? { error: 'Scrivi un indirizzo che inizia con https:// o http://' }
        : { value: text }
    case 'number': {
      if (text === '') return { value: undefined }
      const parsed = parseNumberInput(text)
      return parsed.ok ? { value: parsed.value } : { error: parsed.error }
    }
    case 'date':
      if (text === '') return { value: undefined }
      return isLocalDate(text) ? { value: text } : { error: 'Data non valida' }
  }
}

// ---------------------------------------------------------------------------
// Showing values
// ---------------------------------------------------------------------------

/**
 * The address to open for a link value, only http and https: never
 * "javascript:" or other kinds of address, which could run code.
 */
export function safeLink(value: string): string | null {
  const text = value.trim()
  if (!/^https?:\/\//i.test(text)) return null
  try {
    const url = new URL(text)
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.href
      : null
  } catch {
    return null
  }
}

/** A value as text, e.g. "120 €", "lun 3 mar 2027", "Sì", "Rosso, Blu". */
export function formatValue(
  spec: Pick<FieldSpec, 'type' | 'options'>,
  value: FieldValue,
): string {
  switch (spec.type) {
    case 'number': {
      const amount = value as number
      const cents = spec.options.unit === '€' && !Number.isInteger(amount)
      const text = (cents ? centsFormatter : numberFormatter).format(amount)
      return spec.options.unit ? `${text} ${spec.options.unit}` : text
    }
    case 'date':
      return shortDate(value as string)
    case 'boolean':
      return value === true ? 'Sì' : 'No'
    case 'multi_choice':
      return (value as string[]).join(', ')
    default:
      return String(value)
  }
}

export interface ShownValue {
  key: string
  label: string
  text: string
  /** Links only: the address to open. */
  href: string | null
}

/** The values to show for an event or an item, in the order of the fields. */
export function shownValues(
  specs: readonly Pick<FieldSpec, 'key' | 'label' | 'type' | 'options'>[],
  raw: unknown,
): ShownValue[] {
  const values = readValues(specs, raw)
  return specs.flatMap((spec) => {
    const value = values[spec.key]
    if (value === undefined) return []
    return [
      {
        key: spec.key,
        label: spec.label,
        text: formatValue(spec, value),
        href: spec.type === 'link' ? safeLink(value as string) : null,
      },
    ]
  })
}
