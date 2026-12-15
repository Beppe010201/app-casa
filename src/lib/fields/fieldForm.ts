// The form of one custom field definition (the field editor): from what the
// person typed to a FieldSpec. Pure functions, tested without a screen.

import { z } from '@/lib/zod.ts'
import {
  CHOICE_MAX_LENGTH,
  FIELD_LABEL_MAX_LENGTH,
  FIELD_UNIT_MAX_LENGTH,
  isChoiceType,
  MAX_CHOICES,
  newFieldKey,
  type FieldOptions,
  type FieldSpec,
  type FieldType,
} from './fields.ts'

export interface FieldFormState {
  label: string
  type: FieldType
  /** Choice fields: one choice per line. */
  choices: string
  /** Number fields: e.g. "€" (may be empty). */
  unit: string
  required: boolean
}

export function newFieldForm(): FieldFormState {
  return { label: '', type: 'text', choices: '', unit: '', required: false }
}

export function editFieldForm(field: FieldSpec): FieldFormState {
  return {
    label: field.label,
    type: field.type,
    choices: (field.options.choices ?? []).join('\n'),
    unit: field.options.unit ?? '',
    required: field.required,
  }
}

/** The choices typed, one per line: trimmed, empty lines and repeats left out. */
export function choicesOf(text: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const line of text.split('\n')) {
    const choice = line.trim()
    const key = choice.toLocaleLowerCase('it-IT')
    if (choice === '' || seen.has(key)) continue
    seen.add(key)
    result.push(choice)
  }
  return result
}

const baseSchema = (others: readonly string[]) =>
  z.object({
    label: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome del campo' })
      .max(FIELD_LABEL_MAX_LENGTH, {
        error: `Al massimo ${FIELD_LABEL_MAX_LENGTH} caratteri`,
      })
      .refine(
        (label) =>
          !others.some(
            (other) =>
              other.toLocaleLowerCase('it-IT') ===
              label.toLocaleLowerCase('it-IT'),
          ),
        { error: 'C’è già un campo con questo nome' },
      ),
    unit: z
      .string()
      .trim()
      .max(FIELD_UNIT_MAX_LENGTH, {
        error: `Al massimo ${FIELD_UNIT_MAX_LENGTH} caratteri`,
      }),
    choices: z.string(),
  })

export type FieldFormResult =
  | { ok: true; label: string; options: FieldOptions; required: boolean }
  | { ok: false; errors: Record<string, string> }

/**
 * Checks the form. `others`: the names of the other fields of the same
 * calendar or list (two fields with the same name would be confusing).
 */
export function parseFieldForm(
  form: FieldFormState,
  others: readonly string[],
): FieldFormResult {
  const errors: Record<string, string> = {}
  const parsed = baseSchema(others).safeParse(form)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors[String(issue.path[0])] ??= issue.message
    }
  }
  const options: FieldOptions = {}
  if (isChoiceType(form.type)) {
    const choices = choicesOf(form.choices)
    if (choices.length === 0) errors.choices = 'Scrivi almeno una scelta'
    else if (choices.length > MAX_CHOICES) {
      errors.choices = `Al massimo ${MAX_CHOICES} scelte`
    } else if (choices.some((choice) => choice.length > CHOICE_MAX_LENGTH)) {
      errors.choices = `Ogni scelta al massimo ${CHOICE_MAX_LENGTH} caratteri`
    } else options.choices = choices
  }
  if (form.type === 'number' && parsed.success && parsed.data.unit !== '') {
    options.unit = parsed.data.unit
  }
  if (!parsed.success || Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }
  return {
    ok: true,
    label: parsed.data.label,
    options,
    required: form.required,
  }
}

/** A new field from the checked form, with a key not used yet. */
export function specFromForm(
  result: Extract<FieldFormResult, { ok: true }>,
  type: FieldType,
  takenKeys: readonly string[],
): FieldSpec {
  return {
    key: newFieldKey(result.label, takenKeys),
    label: result.label,
    type,
    options: result.options,
    required: result.required,
  }
}
