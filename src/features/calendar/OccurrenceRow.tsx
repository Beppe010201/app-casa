import { useId } from 'react'
import { hashOf, type Route } from '@/app/routes.ts'
import { colorBackground } from '@/components/colorClasses.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { timeOnDay } from './format.ts'
import type { ShownOccurrence } from './occurrences.ts'

interface OccurrenceRowProps {
  occurrence: ShownOccurrence
  /** The day of the list the row is in. */
  day: LocalDate
  /** Calendars with "Eventi da spuntare": the box to mark it done. */
  onToggleDone?: (occurrence: ShownOccurrence, done: boolean) => void
  /** The page opened (default: the event in the Calendars section). */
  link?: (occurrence: ShownOccurrence) => Route
  /** The emoji shown (default: the calendar's). */
  icon?: string
}

/** One occurrence in a day list: time, calendar, title; opens the event. */
export function OccurrenceRow({
  occurrence,
  day,
  onToggleDone,
  link = (shown) => ({
    name: 'event',
    eventId: shown.event.id,
    key: shown.key,
  }),
  icon,
}: OccurrenceRowProps) {
  const id = useId()
  const { event, calendar } = occurrence
  const done = occurrence.status?.done ?? false
  const time = timeOnDay(occurrence, day)
  const showBox = (calendar?.trackDone ?? true) && onToggleDone !== undefined
  const struck = done ? 'text-slate-400 line-through' : ''

  return (
    <div className="flex items-stretch gap-1">
      {showBox && (
        <span className="flex min-h-11 shrink-0 items-start px-2 py-2">
          <input
            id={id}
            type="checkbox"
            checked={done}
            onChange={(change) =>
              onToggleDone(occurrence, change.target.checked)
            }
            aria-label={`Fatto: ${event.title}, ${time}`}
            className="mt-1 size-5 accent-teal-700"
          />
        </span>
      )}
      <a
        href={hashOf(link(occurrence))}
        className="flex min-h-11 min-w-0 flex-1 items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
      >
        <span
          aria-hidden="true"
          className={`mt-1.5 size-3 shrink-0 rounded-full ${colorBackground(occurrence.color)}`}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`wrap-break-word ${struck}`}>
            <span aria-hidden="true">{icon ?? calendar?.icon ?? '📋'} </span>
            {event.title}
            {(event.rrule !== null || event.rdates !== null) && (
              <span className="text-slate-500" title="Si ripete">
                {' '}
                <span aria-hidden="true">↻</span>
                <span className="sr-only">(si ripete)</span>
              </span>
            )}
            {event.isProject && (
              <span title="Progetto">
                {' '}
                <span aria-hidden="true">📋</span>
                <span className="sr-only">(progetto)</span>
              </span>
            )}
          </span>
          <span className="text-sm text-slate-600">
            {time}
            {done && ' · fatto'}
          </span>
        </span>
      </a>
    </div>
  )
}
