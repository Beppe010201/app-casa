import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { colorBackground } from '@/components/colorClasses.ts'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { CalendarEvent, WasteType } from '@/data/types.ts'
import { wasteTypesRepo } from '@/data/wasteTypesRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { moveRow } from '@/lib/shopping/ordering.ts'
import { WasteTypeEditor } from './WasteTypeEditor.tsx'

interface WasteTypesScreenProps {
  householdId: string
  wasteTypes: WasteType[]
  events: CalendarEvent[]
  apply: (change: CalendarChange) => void
  reload: () => void
}

type Direction = 'up' | 'down'

const moveButton =
  'flex h-11 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent'

/** Settings → Differenziata: the types of waste, in the chosen order. */
export function WasteTypesScreen({
  householdId,
  wasteTypes,
  events,
  apply,
  reload,
}: WasteTypesScreenProps) {
  const [editing, setEditing] = useState<string | 'new'>()
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')
  const [focusAfterMove, setFocusAfterMove] = useState<{
    id: string
    direction: Direction
  }>()
  const list = useRef<HTMLUListElement>(null)

  const ordered = sortCategories(wasteTypes)
  const ruleCount = (id: string) =>
    events.filter((event) => event.wasteTypeId === id).length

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
      const row = ordered.find((type) => type.id === change.id)!
      apply({
        table: 'wasteTypes',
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
      await wasteTypesRepo.setPositions(changes)
    } catch (caught) {
      setFailure(errorMessage(caught))
      reload()
    }
  }

  const rulesText = (count: number) =>
    count === 0
      ? 'Nessuna data di raccolta'
      : count === 1
        ? '1 regola di raccolta'
        : `${count} regole di raccolta`

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        I tipi di rifiuto della casa, con le istruzioni. Le date di raccolta si
        aggiungono dalla sezione Differenziata, aprendo un tipo.
      </p>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {failure && <Notice kind="error">{failure}</Notice>}

      {ordered.length === 0 && (
        <p className="text-slate-600">Nessun tipo di rifiuto.</p>
      )}

      <ul ref={list} className="flex flex-col gap-1">
        {ordered.map((type, index) => (
          <li key={type.id}>
            {editing === type.id ? (
              <WasteTypeEditor
                householdId={householdId}
                wasteType={type}
                wasteTypes={wasteTypes}
                events={events}
                apply={apply}
                onClose={() => setEditing(undefined)}
                onDone={setAnnouncement}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-x-1 rounded-lg px-2 py-1 hover:bg-slate-50">
                <span className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-center gap-x-2 py-1">
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-full ${colorBackground(type.color)}`}
                  />
                  <span aria-hidden="true" className="text-xl">
                    {type.icon}
                  </span>
                  <span className="flex min-w-0 flex-[1_1_6rem] flex-col">
                    <span className="wrap-break-word">{type.name}</span>
                    <span className="text-sm text-slate-600">
                      {rulesText(ruleCount(type.id))}
                    </span>
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end">
                  <button
                    type="button"
                    data-move="up"
                    data-id={type.id}
                    disabled={index === 0}
                    onClick={() => void move(index, 'up')}
                    aria-label={`Sposta su: ${type.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    data-move="down"
                    data-id={type.id}
                    disabled={index === ordered.length - 1}
                    onClick={() => void move(index, 'down')}
                    aria-label={`Sposta giù: ${type.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <IconButton
                    label={`Modifica ${type.name}`}
                    icon={<PencilIcon />}
                    onClick={() => setEditing(type.id)}
                  />
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing === 'new' ? (
        <WasteTypeEditor
          householdId={householdId}
          wasteTypes={wasteTypes}
          events={events}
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
          Nuovo tipo
        </Button>
      )}
    </div>
  )
}
