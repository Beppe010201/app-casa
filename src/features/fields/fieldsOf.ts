// The custom fields of one calendar or one list, in their order.

import type { FieldDefinition } from '@/data/types.ts'

function ordered(fields: FieldDefinition[]): FieldDefinition[] {
  return fields.sort(
    (a, b) => a.position - b.position || a.label.localeCompare(b.label, 'it'),
  )
}

export function calendarFields(
  all: readonly FieldDefinition[],
  calendarId: string,
): FieldDefinition[] {
  return ordered(all.filter((field) => field.calendarId === calendarId))
}

export function listFields(
  all: readonly FieldDefinition[],
  listId: string,
): FieldDefinition[] {
  return ordered(all.filter((field) => field.listId === listId))
}
