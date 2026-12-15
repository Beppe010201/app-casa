// Sections of a project (project_sections) and their items (section_items).
// The database accepts sections only on projects, and writes who checked an
// item and when.

import type { SectionType } from '@/lib/projects/sections.ts'
import { newId } from '@/lib/ids.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import {
  SECTION_COLUMNS,
  SECTION_ITEM_COLUMNS,
  parseSome,
  sectionItemRowSchema,
  sectionRowSchema,
} from './projectRows.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { ProjectSection, SectionItem } from './types.ts'

export interface NewSection {
  householdId: string
  eventId: string
  title: string
  type: SectionType
  body: string | null
  position: number
  /** Chosen by the app when its items are created with it. */
  id?: string
}

export interface SectionChanges {
  title?: string
  body?: string | null
  position?: number
}

export interface NewSectionItem {
  householdId: string
  sectionId: string
  text: string
  quantity: number | null
  unit: string | null
  position: number
  /** Chosen by the app when the item may be sent again. */
  id?: string
}

export interface SectionItemChanges {
  text?: string
  quantity?: number | null
  unit?: string | null
  position?: number
}

function sectionInsert(section: NewSection) {
  return {
    id: section.id ?? newId(),
    household_id: section.householdId,
    event_id: section.eventId,
    title: section.title,
    section_type: section.type,
    body: section.body,
    position: section.position,
  }
}

function itemInsert(item: NewSectionItem) {
  return {
    id: item.id ?? newId(),
    household_id: item.householdId,
    section_id: item.sectionId,
    text: item.text,
    quantity: item.quantity,
    unit: item.unit,
    position: item.position,
  }
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

async function listSections(householdId: string): Promise<ProjectSection[]> {
  const { data, error } = await getSupabase()
    .from('project_sections')
    .select(SECTION_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
  if (error) throw fromDatabaseError(error)
  return parseSome(sectionRowSchema, data)
}

async function createSection(input: NewSection): Promise<ProjectSection> {
  const { data, error } = await getSupabase()
    .from('project_sections')
    .insert(sectionInsert(input))
    .select(SECTION_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(sectionRowSchema, data)
}

/** Several sections at once (from a template): all or nothing. */
async function createSections(
  inputs: readonly NewSection[],
): Promise<ProjectSection[]> {
  if (inputs.length === 0) return []
  const { data, error } = await getSupabase()
    .from('project_sections')
    .insert(inputs.map(sectionInsert))
    .select(SECTION_COLUMNS)
  if (error) throw fromDatabaseError(error)
  return parseSome(sectionRowSchema, data)
}

async function updateSection(
  id: string,
  changes: SectionChanges,
): Promise<ProjectSection> {
  const { data, error } = await getSupabase()
    .from('project_sections')
    .update(changes)
    .eq('id', id)
    .select(SECTION_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(sectionRowSchema, data)
}

/** Deletes the section with its items. */
async function removeSection(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('project_sections')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

async function listItems(householdId: string): Promise<SectionItem[]> {
  const { data, error } = await getSupabase()
    .from('section_items')
    .select(SECTION_ITEM_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
  if (error) throw fromDatabaseError(error)
  return parseSome(sectionItemRowSchema, data)
}

async function createItem(input: NewSectionItem): Promise<SectionItem> {
  const { data, error } = await getSupabase()
    .from('section_items')
    .insert(itemInsert(input))
    .select(SECTION_ITEM_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(sectionItemRowSchema, data)
}

/** Several items at once (from a template): all or nothing. */
async function createItems(
  inputs: readonly NewSectionItem[],
): Promise<SectionItem[]> {
  if (inputs.length === 0) return []
  const { data, error } = await getSupabase()
    .from('section_items')
    .insert(inputs.map(itemInsert))
    .select(SECTION_ITEM_COLUMNS)
  if (error) throw fromDatabaseError(error)
  return parseSome(sectionItemRowSchema, data)
}

async function updateItem(
  id: string,
  changes: SectionItemChanges | { checked: boolean },
): Promise<SectionItem> {
  const { data, error } = await getSupabase()
    .from('section_items')
    .update(changes)
    .eq('id', id)
    .select(SECTION_ITEM_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(sectionItemRowSchema, data)
}

/** Who and when are written by the database. Sending it twice is harmless. */
async function setItemChecked(
  id: string,
  checked: boolean,
): Promise<SectionItem> {
  return updateItem(id, { checked })
}

async function removeItem(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('section_items')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

/** New order (↑ ↓) of sections or items: only those whose position changes. */
async function setPositions(
  table: 'sections' | 'items',
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const dbTable = table === 'sections' ? 'project_sections' : 'section_items'
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from(dbTable)
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

export const projectSectionsRepo = {
  listSections,
  createSection,
  createSections,
  updateSection,
  removeSection,
  listItems,
  createItem,
  createItems,
  updateItem,
  setItemChecked,
  removeItem,
  setPositions,
}
