// A change of a custom field definition, shown at once (both the Spesa and
// the Calendars keep the fields of the house in their state).

import type { FieldDefinition } from '@/data/types.ts'

export type FieldChange =
  | { table: 'fields'; kind: 'upsert'; row: FieldDefinition }
  | { table: 'fields'; kind: 'delete'; id: string }
