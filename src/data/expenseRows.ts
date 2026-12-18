// Rows of the expense tables (Fase 6), checked with Zod as they arrive.

import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { z } from '@/lib/zod.ts'
import { isoTimestamp } from './shoppingRows.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from './types.ts'

export const EXPENSE_CATEGORY_COLUMNS =
  'id, name, icon, color, position, updated_at'
export const EXPENSE_COLUMNS =
  'id, spent_on, amount_cents, category_id, paid_by, note, created_by, created_at, updated_at'
export const EXPENSE_BUDGET_COLUMNS =
  'id, category_id, valid_from, amount_cents, updated_at'

const localDate = z.string().refine(isLocalDate)
const cents = z.number().int()

export const expenseCategoryRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    position: z.number().int(),
    updated_at: isoTimestamp,
  })
  .transform((row): ExpenseCategory => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    position: row.position,
    updatedAt: row.updated_at,
  }))

export const expenseRowSchema = z
  .object({
    id: z.uuid(),
    spent_on: localDate,
    amount_cents: cents,
    category_id: z.uuid().nullable(),
    paid_by: z.uuid().nullable(),
    note: z.string().nullable(),
    created_by: z.uuid().nullable(),
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .transform((row): Expense => ({
    id: row.id,
    spentOn: row.spent_on,
    amountCents: row.amount_cents,
    categoryId: row.category_id,
    paidBy: row.paid_by,
    note: row.note,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

export const expenseBudgetRowSchema = z
  .object({
    id: z.uuid(),
    category_id: z.uuid(),
    valid_from: localDate,
    amount_cents: cents.nullable(),
    updated_at: isoTimestamp,
  })
  .transform((row): ExpenseBudget => ({
    id: row.id,
    categoryId: row.category_id,
    validFrom: row.valid_from,
    amountCents: row.amount_cents,
    updatedAt: row.updated_at,
  }))
