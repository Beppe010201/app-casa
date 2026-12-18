// Helpers of the expense pages (texts and forms), kept apart from the
// components.

import type { Expense, Member } from '@/data/types.ts'
import { centsToInput } from '@/lib/expenses/money.ts'
import type { ExpenseFormInput } from '@/lib/validation/expenseForms.ts'

/** The form filled from an expense (to change it, or to copy it on a day). */
export function expenseFormFrom(
  expense: Expense,
  spentOn: string = expense.spentOn,
): ExpenseFormInput {
  return {
    spentOn,
    amount: centsToInput(expense.amountCents),
    categoryId: expense.categoryId ?? '',
    paidBy: expense.paidBy ?? '',
    note: expense.note ?? '',
  }
}

export function emptyExpenseForm(spentOn: string): ExpenseFormInput {
  return { spentOn, amount: '', categoryId: '', paidBy: '', note: '' }
}

export function memberLabel(member: Member): string {
  return member.displayName ?? 'Senza nome'
}

/** What happens to the expenses of a category when it is deleted. */
export function deleteCategoryText(count: number): string {
  if (count === 0) return 'Non ha spese.'
  return count === 1
    ? 'La sua spesa resta, senza categoria.'
    : `Le sue ${count} spese restano, senza categoria.`
}
