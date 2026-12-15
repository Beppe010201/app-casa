import { useId } from 'react'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import type { FieldDefinition, ListItem } from '@/data/types.ts'
import { customFieldsLine } from '@/features/fields/customFieldsLine.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'

interface ItemRowProps {
  item: ListItem
  /** Custom fields of the list: the filled-in ones go in a small line. */
  fields?: readonly FieldDefinition[]
  onToggle: () => void
  onEdit: () => void
}

/**
 * One item: a tap on the row checks it (a real checkbox, so keyboards and
 * screen readers work); the pencil opens the editor. A checked item has all
 * its text struck through.
 */
export function ItemRow({ item, fields = [], onToggle, onEdit }: ItemRowProps) {
  const id = useId()
  const extra = customFieldsLine(fields, item.customFields)
  const amount = formatAmount(item.quantity, item.unit)
  const struck = item.checked ? 'text-slate-400 line-through' : ''

  return (
    // The name keeps at least 9rem; with very large text the pencil goes below
    <div className="flex flex-wrap items-stretch gap-x-1">
      <label
        htmlFor={id}
        className="flex min-h-11 min-w-0 flex-[1_1_9rem] cursor-pointer items-start gap-2 rounded-lg px-2 py-2 sm:gap-3 hover:bg-slate-50"
      >
        <input
          id={id}
          type="checkbox"
          checked={item.checked}
          onChange={onToggle}
          className="mt-1 size-5 shrink-0 accent-teal-700"
        />
        <span className={`flex min-w-0 flex-1 flex-col ${struck}`}>
          <span className="wrap-break-word">
            {item.name}
            {amount && (
              <span className={item.checked ? '' : 'text-slate-600'}>
                {` · ${amount}`}
              </span>
            )}
          </span>
          {item.note && (
            <span
              className={`text-sm wrap-break-word ${item.checked ? '' : 'text-slate-500'}`}
            >
              {item.note}
            </span>
          )}
          {extra && (
            <span
              className={`text-sm wrap-break-word ${item.checked ? '' : 'text-slate-500'}`}
            >
              {extra}
            </span>
          )}
        </span>
      </label>
      <IconButton
        label={`Modifica ${item.name}`}
        icon={<PencilIcon />}
        onClick={onEdit}
        className="ml-auto"
      />
    </div>
  )
}
