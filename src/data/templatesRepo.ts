// List templates (templates with target_type 'list'). The content is checked
// with Zod when saved and when read: see src/lib/shopping/templatePayload.ts.

import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import {
  LIST_TEMPLATE_SCHEMA_VERSION,
  listTemplatePayloadSchema,
  type ListTemplatePayload,
} from '@/lib/shopping/templatePayload.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { TEMPLATE_COLUMNS, templateRowSchema } from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { ListTemplate } from './types.ts'

export interface NewListTemplate {
  householdId: string
  name: string
  description: string | null
  content: ListTemplatePayload
}

export type ListTemplateChanges = Partial<
  Pick<ListTemplate, 'name' | 'description'>
>

/** Never sends content that would not be readable back. */
function checkedContent(content: ListTemplatePayload): ListTemplatePayload {
  const parsed = listTemplatePayloadSchema.safeParse(content)
  if (!parsed.success) throw new DataError('invalid_request')
  return parsed.data
}

async function listAll(householdId: string): Promise<ListTemplate[]> {
  const { data, error } = await getSupabase()
    .from('templates')
    .select(TEMPLATE_COLUMNS)
    .eq('household_id', householdId)
    .eq('target_type', 'list')
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(templateRowSchema), data)
}

async function create(input: NewListTemplate): Promise<ListTemplate> {
  const payload = checkedContent(input.content)
  const { data, error } = await getSupabase()
    .from('templates')
    .insert({
      id: newId(),
      household_id: input.householdId,
      target_type: 'list',
      name: input.name,
      description: input.description,
      payload,
      schema_version: LIST_TEMPLATE_SCHEMA_VERSION,
    })
    .select(TEMPLATE_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(templateRowSchema, data)
}

async function update(
  id: string,
  changes: ListTemplateChanges,
): Promise<ListTemplate> {
  const { data, error } = await getSupabase()
    .from('templates')
    .update(changes)
    .eq('id', id)
    .select(TEMPLATE_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(templateRowSchema, data)
}

/** "Aggiorna modello da questa lista": the old content is replaced. */
async function replaceContent(
  id: string,
  content: ListTemplatePayload,
): Promise<ListTemplate> {
  const payload = checkedContent(content)
  const { data, error } = await getSupabase()
    .from('templates')
    .update({ payload, schema_version: LIST_TEMPLATE_SCHEMA_VERSION })
    .eq('id', id)
    .select(TEMPLATE_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(templateRowSchema, data)
}

/** Lists made from it stay (they only lose the link). */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('templates').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const templatesRepo = {
  listAll,
  create,
  update,
  replaceContent,
  remove,
}
