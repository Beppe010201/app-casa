import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import {
  fieldDefinitionsRepo,
  type FieldOwner,
} from '@/data/fieldDefinitionsRepo.ts'
import type { FieldDefinition } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import {
  FIELD_TYPE_LABELS,
  isChoiceType,
  MAX_FIELDS,
} from '@/lib/fields/fields.ts'
import { moveRow } from '@/lib/shopping/ordering.ts'
import type { FieldChange } from './fieldChange.ts'
import { FieldForm } from './FieldForm.tsx'

interface FieldsEditorProps {
  householdId: string
  owner: FieldOwner
  /** The fields of this calendar or list, in order (see fieldsOf.ts). */
  fields: FieldDefinition[]
  /** Where the values are, e.g. "negli eventi" or "nelle voci". */
  valuesOf: string
  apply: (change: FieldChange) => void
  reload: () => void
}

type Direction = 'up' | 'down'

const moveButton =
  'flex h-11 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent'

/** Short description under the name, e.g. "Numero (€) · obbligatorio". */
function details(field: FieldDefinition): string {
  let type = FIELD_TYPE_LABELS[field.type]
  if (field.type === 'number' && field.options.unit) {
    type += ` (${field.options.unit})`
  }
  if (isChoiceType(field.type)) {
    const count = field.options.choices?.length ?? 0
    type += `: ${count} ${count === 1 ? 'scelta' : 'scelte'}`
  }
  return field.required ? `${type} · obbligatorio` : type
}

/** The custom fields of a calendar or list: add, change, order, delete. */
export function FieldsEditor({
  householdId,
  owner,
  fields,
  valuesOf,
  apply,
  reload,
}: FieldsEditorProps) {
  const [editing, setEditing] = useState<string | 'new'>()
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')
  const [focusAfterMove, setFocusAfterMove] = useState<{
    id: string
    direction: Direction
  }>()
  const list = useRef<HTMLUListElement>(null)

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
    const changes = moveRow(fields, index, direction === 'up' ? -1 : 1)
    if (!changes) return
    const moved = fields[index]!
    for (const change of changes) {
      const row = fields.find((field) => field.id === change.id)!
      apply({
        table: 'fields',
        kind: 'upsert',
        row: { ...row, position: change.position },
      })
    }
    setFocusAfterMove({ id: moved.id, direction })
    const newIndex = index + (direction === 'up' ? -1 : 1)
    setAnnouncement(
      `${moved.label}: posizione ${newIndex + 1} di ${fields.length}`,
    )
    try {
      await fieldDefinitionsRepo.setPositions(changes)
    } catch (caught) {
      setFailure(errorMessage(caught))
      reload()
    }
  }

  const formProps = {
    householdId,
    owner,
    fields,
    valuesOf,
    apply,
    onClose: () => setEditing(undefined),
    onDone: setAnnouncement,
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {failure && <Notice kind="error">{failure}</Notice>}

      {fields.length === 0 && (
        <p className="text-slate-600">Nessun campo personalizzato.</p>
      )}

      <ul ref={list} className="flex flex-col gap-1">
        {fields.map((field, index) => (
          <li key={field.id}>
            {editing === field.id ? (
              <FieldForm {...formProps} field={field} />
            ) : (
              <div className="flex flex-wrap items-center gap-x-1 rounded-lg px-2 py-1 hover:bg-slate-50">
                <span className="flex min-w-0 flex-[1_1_9.5rem] flex-col py-1">
                  <span className="wrap-break-word">{field.label}</span>
                  <span className="text-sm text-slate-600">
                    {details(field)}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end">
                  <button
                    type="button"
                    data-move="up"
                    data-id={field.id}
                    disabled={index === 0}
                    onClick={() => void move(index, 'up')}
                    aria-label={`Sposta su: ${field.label}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    data-move="down"
                    data-id={field.id}
                    disabled={index === fields.length - 1}
                    onClick={() => void move(index, 'down')}
                    aria-label={`Sposta giù: ${field.label}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <IconButton
                    label={`Modifica ${field.label}`}
                    icon={<PencilIcon />}
                    onClick={() => setEditing(field.id)}
                  />
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing === 'new' ? (
        <FieldForm {...formProps} />
      ) : fields.length >= MAX_FIELDS ? (
        <p className="text-sm text-slate-600">Al massimo {MAX_FIELDS} campi.</p>
      ) : (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => setEditing('new')}
        >
          Nuovo campo
        </Button>
      )}
    </div>
  )
}
