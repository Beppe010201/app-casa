import { useEffect, useRef, useState } from 'react'
import { hashOf } from '@/app/routes.ts'
import { Button } from '@/components/Button.tsx'
import { colorBackground } from '@/components/colorClasses.ts'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { calendarsRepo } from '@/data/calendarsRepo.ts'
import type { Calendar, CalendarEvent, FieldDefinition } from '@/data/types.ts'
import { calendarTemplatesRepo } from '@/data/templatesRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { calendarFields } from '@/features/fields/fieldsOf.ts'
import { CalendarFromTemplate } from '@/features/templates/CalendarFromTemplate.tsx'
import { linkCalendarTemplate } from '@/features/templates/fromTemplate.ts'
import { TemplateActions } from '@/features/templates/TemplateActions.tsx'
import { templateFromCalendar } from '@/lib/templates/calendarTemplate.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { moveRow } from '@/lib/shopping/ordering.ts'
import { calendarDeleteCounts } from './calendarDelete.ts'
import { CalendarEditor } from './CalendarEditor.tsx'

interface CalendarsScreenProps {
  householdId: string
  calendars: Calendar[]
  events: CalendarEvent[]
  /** Custom fields of all the calendars. */
  fields?: readonly FieldDefinition[]
  apply: (change: CalendarChange) => void
  reload: () => void
}

type Direction = 'up' | 'down'

const moveButton =
  'flex h-11 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent'

/** Short description under the name: who sees it, and the "done" box. */
function details(calendar: Calendar): string {
  const parts = [calendar.visibility === 'private' ? 'Personale' : 'Condiviso']
  if (calendar.kind === 'waste') parts.unshift('Differenziata')
  if (calendar.trackDone) parts.push('eventi da spuntare')
  return parts.join(' · ')
}

/** Settings → Calendari: the calendars the person sees, in the chosen order. */
export function CalendarsScreen({
  householdId,
  calendars,
  events,
  fields = [],
  apply,
  reload,
}: CalendarsScreenProps) {
  const [editing, setEditing] = useState<string | 'new' | 'fromTemplate'>()
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')
  const [focusAfterMove, setFocusAfterMove] = useState<{
    id: string
    direction: Direction
  }>()
  const list = useRef<HTMLUListElement>(null)

  // Same order rule as the categories: position, then name
  const ordered = sortCategories(calendars)

  const fieldCount = (id: string) =>
    fields.filter((field) => field.calendarId === id).length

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
      const row = ordered.find((calendar) => calendar.id === change.id)!
      apply({
        table: 'calendars',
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
      await calendarsRepo.setPositions(changes)
    } catch (caught) {
      setFailure(errorMessage(caught))
      reload()
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        I calendari condivisi li vedono tutti in casa, quelli personali solo tu.
        L’ordine è quello del filtro e dei colori nelle viste.
      </p>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {failure && <Notice kind="error">{failure}</Notice>}

      {ordered.length === 0 && (
        <p className="text-slate-600">
          Nessun calendario: creane uno per aggiungere eventi.
        </p>
      )}

      <ul ref={list} className="flex flex-col gap-1">
        {ordered.map((calendar, index) => (
          <li key={calendar.id}>
            {editing === calendar.id ? (
              <div className="flex flex-col gap-3">
                <CalendarEditor
                  householdId={householdId}
                  calendar={calendar}
                  calendars={calendars}
                  deleteCounts={calendarDeleteCounts(calendar, events)}
                  apply={apply}
                  onDeleted={reload}
                  onClose={() => setEditing(undefined)}
                  onDone={setAnnouncement}
                />
                {calendar.kind !== 'waste' && (
                  // Outside the form of the editor: it has its own form
                  <TemplateActions
                    repo={calendarTemplatesRepo}
                    householdId={householdId}
                    originId={calendar.templateId}
                    defaultName={calendar.name}
                    content={() =>
                      templateFromCalendar(
                        calendar,
                        calendarFields(fields, calendar.id),
                      )
                    }
                    keeps="Il modello ricorda emoji, colore, “Eventi da spuntare” e i campi degli eventi, come sono salvati ora. Gli eventi non entrano nel modello."
                    updateQuestion={(name) =>
                      `Sovrascrivere il modello “${name}” con questo calendario così com’è salvato ora?`
                    }
                    link={async (template) =>
                      apply(
                        await linkCalendarTemplate(calendar.id, template.id),
                      )
                    }
                  />
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-1 rounded-lg px-2 py-1 hover:bg-slate-50">
                <span className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-center gap-x-2 py-1">
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-full ${colorBackground(calendar.color)}`}
                  />
                  <span aria-hidden="true" className="text-xl">
                    {calendar.icon}
                  </span>
                  <span className="flex min-w-0 flex-[1_1_6rem] flex-col">
                    <span className="wrap-break-word">{calendar.name}</span>
                    <span className="text-sm text-slate-600">
                      {details(calendar)}
                    </span>
                    {calendar.kind !== 'waste' && (
                      <a
                        href={hashOf({
                          name: 'calendarFields',
                          calendarId: calendar.id,
                        })}
                        className="self-start py-1 text-sm text-teal-800 underline underline-offset-2"
                      >
                        {fieldCount(calendar.id) === 0
                          ? 'Campi degli eventi'
                          : `Campi degli eventi (${fieldCount(calendar.id)})`}
                      </a>
                    )}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end">
                  <button
                    type="button"
                    data-move="up"
                    data-id={calendar.id}
                    disabled={index === 0}
                    onClick={() => void move(index, 'up')}
                    aria-label={`Sposta su: ${calendar.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    data-move="down"
                    data-id={calendar.id}
                    disabled={index === ordered.length - 1}
                    onClick={() => void move(index, 'down')}
                    aria-label={`Sposta giù: ${calendar.name}`}
                    className={moveButton}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <IconButton
                    label={`Modifica ${calendar.name}`}
                    icon={<PencilIcon />}
                    onClick={() => setEditing(calendar.id)}
                  />
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing === 'new' ? (
        <CalendarEditor
          householdId={householdId}
          calendars={calendars}
          deleteCounts={{ removed: 0, removedProjects: 0, kept: 0 }}
          apply={apply}
          onClose={() => setEditing(undefined)}
          onDone={setAnnouncement}
        />
      ) : editing === 'fromTemplate' ? (
        <CalendarFromTemplate
          householdId={householdId}
          calendars={calendars}
          apply={apply}
          onClose={() => setEditing(undefined)}
          onDone={setAnnouncement}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing('new')}>
            Nuovo calendario
          </Button>
          <Button
            variant="secondary"
            onClick={() => setEditing('fromTemplate')}
          >
            Nuovo calendario da modello
          </Button>
        </div>
      )}
    </div>
  )
}
