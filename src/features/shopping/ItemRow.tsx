import { useId } from 'react'
import type { ListItem } from '@/data/types.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'

interface ItemRowProps {
  item: ListItem
  onToggle: () => void
  onEdit: () => void
}

/**
 * One item: a tap on the row checks it (a real checkbox, so keyboards and
 * screen readers work); the pencil opens the editor. A checked item has all
 * its text struck through.
 */
export function ItemRow({ item, onToggle, onEdit }: ItemRowProps) {
  const id = useId()
  const amount = formatAmount(item.quantity, item.unit)
  const struck = item.checked ? 'text-slate-400 line-through' : ''

  return (
    <div className="flex items-stretch gap-1">
      <label
        htmlFor={id}
        className="flex min-h-11 flex-1 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"
      >
        <input
          id={id}
          type="checkbox"
          checked={item.checked}
          onChange={onToggle}
          className="mt-1 size-5 shrink-0 accent-teal-700"
        />
        <span className={`flex min-w-0 flex-col ${struck}`}>
          <span className="wrap-anywhere">
            {item.name}
            {amount && (
              <span className={item.checked ? '' : 'text-slate-600'}>
                {` · ${amount}`}
              </span>
            )}
          </span>
          {item.note && (
            <span
              className={`text-sm wrap-anywhere ${item.checked ? '' : 'text-slate-500'}`}
            >
              {item.note}
            </span>
          )}
        </span>
      </label>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Modifica ${item.name}`}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </div>
  )
}
