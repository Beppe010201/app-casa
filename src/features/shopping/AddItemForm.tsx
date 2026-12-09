// "Aggiungi alla lista" with suggestions from the catalog while typing.
//
// ARIA "combobox with list autocomplete": the input keeps the keyboard focus;
// ↓ ↑ move through the suggestions (screen readers read the active one),
// Enter adds the active suggestion (or the typed text), Esc closes the list.

import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { listItemsRepo } from '@/data/listItemsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ListItem, Product, ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'
import { productKey, suggestProducts } from '@/lib/shopping/suggestions.ts'
import { itemNameSchema } from '@/lib/validation/shoppingForms.ts'
import {
  draftFromName,
  draftFromProduct,
  type ItemDraft,
} from './catalogDraft.ts'

const MAX_SUGGESTIONS = 6

interface AddItemFormProps {
  householdId: string
  listId: string
  items: readonly ListItem[]
  products: readonly Product[]
  categories: readonly ShoppingCategory[]
  apply: (change: ShoppingChange) => void
}

export function AddItemForm({
  householdId,
  listId,
  items,
  products,
  categories,
  apply,
}: AddItemFormProps) {
  const listboxId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [nameError, setNameError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [adding, setAdding] = useState(false)

  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const categoryIds = new Set(categoryById.keys())
  // Products already in this list, still to buy, are not suggested again
  const exclude = new Set(
    items.filter((item) => !item.checked).map((item) => productKey(item.name)),
  )
  const suggestions = open
    ? suggestProducts(products, name, { exclude, limit: MAX_SUGGESTIONS })
    : []
  const expanded = suggestions.length > 0
  const optionId = (index: number) => `${listboxId}-${index}`

  function close() {
    setOpen(false)
    setActive(-1)
  }

  async function add(draft: ItemDraft) {
    setFailure(undefined)
    setAdding(true)
    try {
      const item = await listItemsRepo.add({ householdId, listId, ...draft })
      apply({ table: 'items', kind: 'upsert', row: item })
      setName('')
      close()
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setAdding(false)
      // Ready for the next item
      input.current?.focus()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = itemNameSchema.safeParse(name)
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message)
      return
    }
    setNameError(undefined)
    void add(draftFromName(parsed.data, products, categoryIds))
  }

  function choose(product: Product) {
    setNameError(undefined)
    void add(draftFromProduct(product, categoryIds))
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!open) setOpen(true)
        setActive((index) =>
          Math.min(index + 1, Math.max(suggestions.length - 1, 0)),
        )
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((index) => Math.max(index - 1, -1))
        break
      case 'Enter':
        if (expanded && active >= 0 && suggestions[active]) {
          event.preventDefault()
          choose(suggestions[active])
        }
        break
      case 'Escape':
        if (expanded) {
          event.preventDefault()
          close()
        }
        break
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-wrap items-start gap-x-2"
      >
        <div className="relative min-w-0 flex-[1_1_10rem]">
          <TextField
            ref={input}
            label="Aggiungi alla lista"
            placeholder="Es. latte"
            value={name}
            onChange={(value) => {
              setName(value)
              setOpen(true)
              setActive(-1)
            }}
            onKeyDown={onKeyDown}
            onBlur={close}
            error={nameError}
            autoComplete="off"
            enterKeyHint="done"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listboxId : undefined}
            aria-activedescendant={
              expanded && active >= 0 ? optionId(active) : undefined
            }
          />
          {expanded && (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Suggerimenti"
              className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg bg-white py-1 shadow-lg ring-1 ring-slate-200"
            >
              {suggestions.map((product, index) => {
                const category = product.categoryId
                  ? categoryById.get(product.categoryId)
                  : undefined
                const amount = formatAmount(
                  product.defaultQuantity,
                  product.defaultUnit,
                )
                return (
                  <li
                    key={product.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    // Keep the focus in the input: a tap must not close the list first
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(product)}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 ${
                      index === active ? 'bg-teal-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span aria-hidden="true" className="w-6 text-center">
                      {category?.icon ?? ''}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="wrap-break-word">
                        {product.name}
                        {amount && (
                          <span className="text-slate-600">{` · ${amount}`}</span>
                        )}
                      </span>
                      {category && (
                        <span className="text-xs text-slate-500">
                          {category.name}
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {/* mt-6: level with the input, below its label */}
        <Button
          type="submit"
          busy={adding}
          className="mt-6 shrink-0 px-3 sm:px-4"
        >
          Aggiungi
        </Button>
      </form>
      <p role="status" className="sr-only">
        {expanded
          ? `${suggestions.length} ${suggestions.length === 1 ? 'suggerimento' : 'suggerimenti'}: frecce per scegliere`
          : ''}
      </p>
      {failure && <Notice kind="error">{failure}</Notice>}
    </div>
  )
}
