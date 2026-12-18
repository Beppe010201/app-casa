import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { colorBackground } from '@/components/colorClasses.ts'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import { expenseCategoriesRepo } from '@/data/expensesRepo.ts'
import type { ExpenseChange } from '@/data/expensesRealtime.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { moveRow } from '@/lib/shopping/ordering.ts'
import { formatCents } from '@/lib/expenses/money.ts'
import { budgetFor, type MonthKey } from '@/lib/expenses/summary.ts'
import { ExpenseCategoryEditor } from './ExpenseCategoryEditor.tsx'

interface ExpenseCategoriesScreenProps {
  householdId: string
  categories: ExpenseCategory[]
  expenses: Expense[]
  budgets: ExpenseBudget[]
  current: MonthKey
  apply: (change: ExpenseChange) => void
  reload: () => void
}

type Direction = 'up' | 'down'

const moveButton =
  'flex h-11 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent'

/** Settings → Categorie delle spese: categories in order, with their budget. */
export function ExpenseCategoriesScreen({
  householdId,
  categories,
  expenses,
  budgets,
  current,
  apply,
  reload,
}: ExpenseCategoriesScreenProps) {
  const [editing, setEditing] = useState<string | 'new'>()
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')
  const [focusAfterMove, setFocusAfterMove] = useState<{
    id: string
    direction: Direction
  }>()
  const list = useRef<HTMLUListElement>(null)

  const ordered = sortCategories(categories)

  // After a move keep the focus on the arrow of the moved row
  useEffect(() => {
    if (!focusAfterMove || !list.current) return
    const { id, direction } = focusAfterMove
    const other: Direction = direction === 'up' ? 'down' : 'up'
    const find = (d: Direction) =>
      list.current?.querySelector<HTMLButtonElement>(
        `[data-move="${d}"][data-id="${id}"]`,
      )
    const button = find(direction)
    ;(button && !button.disabled ? button : find(other))?.focus()
    setFocusAfterMove(undefined)
  }, [focusAfterMove])

  async function move(index: number, direction: Direction) {
    setFailure(undefined)
    const changes = moveRow(ordered, index, direction === 'up' ? -1 : 1)
    if (!changes) return
    const moved = ordered[index]!
    for (const change of changes) {
      const row = ordered.find((row) => row.id === change.id)!
      apply({
        table: 'expenseCategories',
        kind: 'upsert',
        row: { ...row, position: change.position },
      })
    }
    setFocusAfterMove({ id: moved.id, direction })
    const newIndex = index + (direction === 'up' ? -1 : 1)
    setAnnouncement(
      `${moved.name}: posizione ${newIndex + 1} di ${ordered.length}`,
    )
    try {
      await expenseCategoriesRepo.setPositions(changes)
    } catch (caught) {
      setFailure(errorMessage(caught))
      reload()
    }
  }

  const budgetText = (id: string) => {
    const budget = budgetFor(budgets, id, current)
    return budget === null
      ? 'Nessun budget'
      : `Budget: ${formatCents(budget)} al mese`
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Le categorie delle spese della casa, con il budget mensile
        (facoltativo). Una spesa può anche restare senza categoria.
      </p>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {failure && <Notice kind="error">{failure}</Notice>}

      {ordered.length === 0 && (
        <p className="text-slate-600">Nessuna categoria.</p>
      )}

      <ul ref={list} className="flex flex-col gap-1">
        {ordered.map((category, index) => (
          <li key={category.id}>
            {editing === category.id ? (
              <ExpenseCategoryEditor
                householdId={householdId}
                category={category}
                categories={categories}
                expenses={expenses}
                budgets={budgets}
                current={current}
                apply={apply}
                onClose={() => setEditing(undefined)}
                onDone={setAnnouncement}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-x-1 rounded-lg px-2 py-1 hover:bg-slate-50">
                <span className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-center gap-x-2 py-1">
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-full ${colorBackground(category.color)}`}
                  />
                  <span aria-hidden="true" className="text-xl">
                    {category.icon}
                  </span>
                  <span className="flex min-w-0 flex-[1_1_6rem] flex-col">
                    <span className="wrap-break-word">{category.name}</span>
                    <span className="text-sm text-slate-600">
                      {budgetText(category.id)}
                    </span>
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end">
                  <button
                    type="button"
                    data-move="up"
                    data-id={category.id}
                    disabled={index === 0}
                    onClick={() => void move(index, 'up')}
                    aria-label={`Sposta su: ${category.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    data-move="down"
                    data-id={category.id}
                    disabled={index === ordered.length - 1}
                    onClick={() => void move(index, 'down')}
                    aria-label={`Sposta giù: ${category.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <IconButton
                    label={`Modifica ${category.name}`}
                    icon={<PencilIcon />}
                    onClick={() => setEditing(category.id)}
                  />
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing === 'new' ? (
        <ExpenseCategoryEditor
          householdId={householdId}
          categories={categories}
          expenses={expenses}
          budgets={budgets}
          current={current}
          apply={apply}
          onClose={() => setEditing(undefined)}
          onDone={setAnnouncement}
        />
      ) : (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => setEditing('new')}
        >
          Nuova categoria
        </Button>
      )}
    </div>
  )
}
