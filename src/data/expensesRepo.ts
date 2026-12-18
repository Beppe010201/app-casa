// Expenses, their categories and monthly budgets (Fase 6). Everything is
// written online only: without a connection the expenses can be read from
// the copy on the device, not changed (choice of the user, docs/DECISIONI.md).

import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import {
  EXPENSE_BUDGET_COLUMNS,
  EXPENSE_CATEGORY_COLUMNS,
  EXPENSE_COLUMNS,
  expenseBudgetRowSchema,
  expenseCategoryRowSchema,
  expenseRowSchema,
} from './expenseRows.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from './types.ts'

// ---------------------------------------------------------------- categories

export interface ExpenseCategoryFields {
  name: string
  icon: string
  color: string
}

export interface NewExpenseCategory extends ExpenseCategoryFields {
  householdId: string
  position: number
}

async function listCategories(householdId: string): Promise<ExpenseCategory[]> {
  const { data, error } = await getSupabase()
    .from('expense_categories')
    .select(EXPENSE_CATEGORY_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(expenseCategoryRowSchema), data)
}

async function createCategory(
  input: NewExpenseCategory,
): Promise<ExpenseCategory> {
  const { data, error } = await getSupabase()
    .from('expense_categories')
    .insert({
      id: newId(),
      household_id: input.householdId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      position: input.position,
    })
    .select(EXPENSE_CATEGORY_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(expenseCategoryRowSchema, data)
}

async function updateCategory(
  id: string,
  changes: Partial<ExpenseCategoryFields>,
): Promise<ExpenseCategory> {
  const { data, error } = await getSupabase()
    .from('expense_categories')
    .update(changes)
    .eq('id', id)
    .select(EXPENSE_CATEGORY_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(expenseCategoryRowSchema, data)
}

/** New order (↑ ↓): only the categories whose position changes. */
async function setCategoryPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('expense_categories')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** Its expenses stay, without a category; its budgets go with it. */
async function removeCategory(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('expense_categories')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const expenseCategoriesRepo = {
  listAll: listCategories,
  create: createCategory,
  update: updateCategory,
  setPositions: setCategoryPositions,
  remove: removeCategory,
}

// ---------------------------------------------------------------- expenses

export interface ExpenseFields {
  spentOn: string
  amountCents: number
  categoryId: string | null
  paidBy: string | null
  note: string | null
}

function expenseColumns(
  fields: Partial<ExpenseFields>,
): Record<string, unknown> {
  const columns: Record<string, unknown> = {}
  if (fields.spentOn !== undefined) columns.spent_on = fields.spentOn
  if (fields.amountCents !== undefined)
    columns.amount_cents = fields.amountCents
  if (fields.categoryId !== undefined) columns.category_id = fields.categoryId
  if (fields.paidBy !== undefined) columns.paid_by = fields.paidBy
  if (fields.note !== undefined) columns.note = fields.note
  return columns
}

/** All expenses of the household (two people: a few thousand rows at most). */
async function listExpenses(householdId: string): Promise<Expense[]> {
  const { data, error } = await getSupabase()
    .from('expenses')
    .select(EXPENSE_COLUMNS)
    .eq('household_id', householdId)
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(expenseRowSchema), data)
}

async function createExpense(
  householdId: string,
  fields: ExpenseFields,
): Promise<Expense> {
  const { data, error } = await getSupabase()
    .from('expenses')
    .insert({
      id: newId(),
      household_id: householdId,
      ...expenseColumns(fields),
    })
    .select(EXPENSE_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(expenseRowSchema, data)
}

async function updateExpense(
  id: string,
  changes: Partial<ExpenseFields>,
): Promise<Expense> {
  const { data, error } = await getSupabase()
    .from('expenses')
    .update(expenseColumns(changes))
    .eq('id', id)
    .select(EXPENSE_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(expenseRowSchema, data)
}

async function removeExpense(id: string): Promise<void> {
  const { error } = await getSupabase().from('expenses').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const expensesRepo = {
  listAll: listExpenses,
  create: createExpense,
  update: updateExpense,
  remove: removeExpense,
}

// ---------------------------------------------------------------- budgets

async function listBudgets(householdId: string): Promise<ExpenseBudget[]> {
  const { data, error } = await getSupabase()
    .from('expense_budgets')
    .select(EXPENSE_BUDGET_COLUMNS)
    .eq('household_id', householdId)
    .order('valid_from')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(expenseBudgetRowSchema), data)
}

/**
 * The budget of a category from a month on (null = no budget from then):
 * the row of that month is added, or changed if it is already there. Past
 * months keep their own rows.
 */
async function setBudgetFrom(
  householdId: string,
  categoryId: string,
  validFrom: string,
  amountCents: number | null,
): Promise<ExpenseBudget> {
  const supabase = getSupabase()
  const inserted = await supabase
    .from('expense_budgets')
    .insert({
      id: newId(),
      household_id: householdId,
      category_id: categoryId,
      valid_from: validFrom,
      amount_cents: amountCents,
    })
    .select(EXPENSE_BUDGET_COLUMNS)
    .single()
  if (!inserted.error) return parseRow(expenseBudgetRowSchema, inserted.data)
  if (inserted.error.code !== '23505') throw fromDatabaseError(inserted.error)

  // Already a row for that month: only its amount changes
  const { data, error } = await supabase
    .from('expense_budgets')
    .update({ amount_cents: amountCents })
    .eq('category_id', categoryId)
    .eq('valid_from', validFrom)
    .select(EXPENSE_BUDGET_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(expenseBudgetRowSchema, data)
}

export const expenseBudgetsRepo = {
  listAll: listBudgets,
  setFrom: setBudgetFrom,
}
