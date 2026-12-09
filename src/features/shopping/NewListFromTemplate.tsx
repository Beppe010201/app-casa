import { useId, useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ShoppingCategory } from '@/data/types.ts'
import { FromTemplateForm } from './FromTemplateForm.tsx'
import {
  isReadable,
  itemCount,
  sortTemplates,
  useListTemplates,
} from './useListTemplates.ts'

interface NewListFromTemplateProps {
  householdId: string
  categories: readonly ShoppingCategory[]
  apply: (change: ShoppingChange) => void
}

/** Quick action of the Shopping page; shown only when there is a template. */
export function NewListFromTemplate({
  householdId,
  categories,
  apply,
}: NewListFromTemplateProps) {
  const { templates, loadError, reload } = useListTemplates(householdId)
  const [open, setOpen] = useState(false)
  const [chosenId, setChosenId] = useState<string>()
  const selectId = useId()

  if (loadError) {
    return (
      <div className="flex flex-col gap-2">
        <Notice kind="error">{`Modelli non caricati. ${loadError}`}</Notice>
        <Button variant="link" className="self-start" onClick={reload}>
          Riprova
        </Button>
      </div>
    )
  }

  const readable = sortTemplates((templates ?? []).filter(isReadable))
  if (readable.length === 0) return null

  const chosen =
    readable.find((template) => template.id === chosenId) ?? readable[0]!

  if (!open) {
    return (
      <Button
        variant="secondary"
        className="self-start"
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        Nuova lista da modello
      </Button>
    )
  }

  return (
    <section
      aria-label="Nuova lista da modello"
      className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={selectId} className="font-medium">
          Modello
        </label>
        <select
          id={selectId}
          value={chosen.id}
          onChange={(event) => setChosenId(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        >
          {readable.map((template) => (
            <option key={template.id} value={template.id}>
              {`${template.name} (${itemCount(template.content.items.length)})`}
            </option>
          ))}
        </select>
        {chosen.description && (
          <p className="text-sm text-slate-600">{chosen.description}</p>
        )}
      </div>
      <FromTemplateForm
        // A new name field (the template's name) for each template
        key={chosen.id}
        householdId={householdId}
        template={chosen}
        categories={categories}
        apply={apply}
        onCancel={() => setOpen(false)}
      />
    </section>
  )
}
