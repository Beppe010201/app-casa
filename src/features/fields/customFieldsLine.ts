import { shownValues, type FieldSpec } from '@/lib/fields/fields.ts'

/** One short line, e.g. "Marca: Granarolo · Bio: Sì" (rows of a list). */
export function customFieldsLine(
  fields: readonly FieldSpec[],
  values: unknown,
): string {
  return shownValues(fields, values)
    .map((value) => `${value.label}: ${value.text.replace(/\s+/g, ' ')}`)
    .join(' · ')
}
