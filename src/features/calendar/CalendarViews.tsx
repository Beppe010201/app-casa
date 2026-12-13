import { useId, useState } from 'react'
import { navigate } from '@/app/useRoute.ts'
import { hashOf, type CalendarView } from '@/app/routes.ts'
import { colorBackground } from '@/components/colorClasses.ts'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
} from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { Calendar } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { WEEKDAY_SHORT } from '@/lib/recurrence/describe.ts'
import {
  addDays,
  addMonths,
  dateParts,
  endOfMonth,
  startOfMonth,
  startOfWeek,
  type LocalDate,
} from '@/lib/recurrence/localDate.ts'
import { todayIn } from '@/lib/recurrence/zoned.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { useOnline } from '@/lib/useOnline.ts'
import { dayTitle, monthTitle, rangeTitle, relativeDay } from './format.ts'
import {
  dotColors,
  occurrencesBetween,
  onDay,
  type CalendarRows,
  type ShownOccurrence,
} from './occurrences.ts'
import { OccurrenceRow } from './OccurrenceRow.tsx'
import {
  hiddenWithPick,
  lastPick,
  rememberPick,
  visibleCalendars,
} from './quickPick.ts'

/** Days shown by the agenda at once. */
export const AGENDA_DAYS = 30

interface CalendarViewsProps {
  view: CalendarView
  /** Day chosen in the address; null = today. */
  date: LocalDate | null
  rows: CalendarRows
  hidden: string[]
  setHidden: (hidden: string[]) => Promise<void>
  onToggleDone?: (occurrence: ShownOccurrence, done: boolean) => void
}

const VIEWS: { view: CalendarView; label: string }[] = [
  { view: 'agenda', label: 'Agenda' },
  { view: 'month', label: 'Mese' },
  { view: 'week', label: 'Settimana' },
]

/** Range of days of a view around a day, and the days to move with ‹ ›. */
function rangeOf(view: CalendarView, day: LocalDate) {
  switch (view) {
    case 'agenda':
      return { from: day, to: addDays(day, AGENDA_DAYS - 1) }
    case 'week': {
      const from = startOfWeek(day)
      return { from, to: addDays(from, 6) }
    }
    case 'month':
      return {
        from: startOfWeek(startOfMonth(day)),
        to: addDays(startOfWeek(endOfMonth(day)), 6),
      }
  }
}

function step(view: CalendarView, day: LocalDate, direction: -1 | 1) {
  switch (view) {
    case 'agenda':
      return addDays(day, direction * AGENDA_DAYS)
    case 'week':
      return addDays(day, direction * 7)
    case 'month':
      return addMonths(day, direction)
  }
}

const PREVIOUS: Record<CalendarView, string> = {
  agenda: 'Giorni precedenti',
  week: 'Settimana precedente',
  month: 'Mese precedente',
}
const NEXT: Record<CalendarView, string> = {
  agenda: 'Giorni successivi',
  week: 'Settimana successiva',
  month: 'Mese successivo',
}

const navButton =
  'flex size-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none'

/** The Calendars page: view tabs, ‹ › Oggi, filter, the chosen view. */
export function CalendarViews({
  view,
  date,
  rows,
  hidden,
  setHidden,
  onToggleDone,
}: CalendarViewsProps) {
  const today = todayIn()
  const day = date ?? today
  const { from, to } = rangeOf(view, day)
  const [pick, setPick] = useState(lastPick)
  const visible = visibleCalendars(rows.calendars, hidden)
  // A calendar picked and then hidden or deleted: back to "Tutti"
  const shownPick = pick !== null && visible.includes(pick) ? pick : null
  const choosePick = (calendarId: string | null) => {
    rememberPick(calendarId)
    setPick(calendarId)
  }
  const occurrences = occurrencesBetween(
    rows,
    hiddenWithPick(rows.calendars, hidden, shownPick),
    from,
    to,
  )
  // ‹ › and Oggi replace the address: Back leaves the section, it does not
  // go back month by month
  const go = (target: { view?: CalendarView; date: LocalDate | null }) =>
    navigate(
      { name: 'calendar', view: target.view ?? view, date: target.date },
      { replace: true },
    )

  const title =
    view === 'month'
      ? monthTitle(day)
      : view === 'week'
        ? rangeTitle(from, to)
        : `${rangeTitle(from, to)}`

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="Viste"
          className="flex max-w-full flex-wrap rounded-lg bg-slate-100 p-1"
        >
          {VIEWS.map((entry) => (
            <a
              key={entry.view}
              href={hashOf({ name: 'calendar', view: entry.view, date })}
              aria-current={entry.view === view ? 'page' : undefined}
              onClick={(event) => {
                event.preventDefault()
                go({ view: entry.view, date })
              }}
              className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none ${
                entry.view === view
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              {entry.label}
            </a>
          ))}
        </nav>
        <a
          href={hashOf({ name: 'newEvent', date: date ?? null })}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 font-medium text-white hover:bg-teal-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <PlusIcon />
          Nuovo evento
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          className={navButton}
          aria-label={PREVIOUS[view]}
          onClick={() => go({ date: step(view, day, -1) })}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button"
          className={navButton}
          aria-label={NEXT[view]}
          onClick={() => go({ date: step(view, day, 1) })}
        >
          <ChevronRightIcon />
        </button>
        {/* No min-w-0: a long word pushes "Oggi" to the next line instead of
            running under it (large text on narrow screens) */}
        <h2 className="flex-1 text-lg font-semibold first-letter:uppercase">
          {title}
        </h2>
        <button
          type="button"
          className="min-h-11 rounded-lg px-3 font-medium text-teal-800 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          onClick={() => go({ date: null })}
        >
          Oggi
        </button>
      </div>

      <QuickPick
        calendars={rows.calendars.filter((calendar) =>
          visible.includes(calendar.id),
        )}
        pick={shownPick}
        onPick={choosePick}
      />

      <CalendarFilter
        calendars={rows.calendars}
        hidden={hidden}
        setHidden={setHidden}
      />

      {view === 'month' && (
        <MonthGrid
          day={day}
          today={today}
          occurrences={occurrences}
          onChoose={(chosen) => go({ date: chosen })}
        />
      )}

      {view === 'month' ? (
        <DayList
          days={[day]}
          today={today}
          occurrences={occurrences}
          onToggleDone={onToggleDone}
          showEmpty
        />
      ) : (
        <DayList
          days={daysBetweenInclusive(from, to)}
          today={today}
          occurrences={occurrences}
          onToggleDone={onToggleDone}
          showEmpty={view === 'week'}
        />
      )}

      {view === 'agenda' && occurrences.length === 0 && (
        <p className="text-slate-600">
          Nessun evento in questi {AGENDA_DAYS} giorni.
        </p>
      )}
    </div>
  )
}

function daysBetweenInclusive(from: LocalDate, to: LocalDate): LocalDate[] {
  const days: LocalDate[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

interface DayListProps {
  days: LocalDate[]
  today: LocalDate
  occurrences: ShownOccurrence[]
  onToggleDone?: (occurrence: ShownOccurrence, done: boolean) => void
  /** Show the days without events too ("Niente"). */
  showEmpty: boolean
}

/** Days one under the other, each with its occurrences in order. */
function DayList({
  days,
  today,
  occurrences,
  onToggleDone,
  showEmpty,
}: DayListProps) {
  const thisYear = dateParts(today).year
  const shown = days
    .map((day) => ({ day, items: onDay(occurrences, day) }))
    .filter((entry) => showEmpty || entry.items.length > 0)
  return (
    <div className="flex flex-col gap-4">
      {shown.map(({ day, items }) => (
        <section key={day} aria-labelledby={`day-${day}`}>
          <h3
            id={`day-${day}`}
            className={`mb-1 text-sm font-semibold first-letter:uppercase ${
              day === today ? 'text-teal-800' : 'text-slate-700'
            }`}
          >
            {relativeDay(day, today, thisYear)}
          </h3>
          {items.length === 0 ? (
            <p className="px-2 text-sm text-slate-500">Niente</p>
          ) : (
            <ul className="flex flex-col">
              {items.map((occurrence) => (
                <li key={`${occurrence.event.id}/${occurrence.key}`}>
                  <OccurrenceRow
                    occurrence={occurrence}
                    day={day}
                    onToggleDone={onToggleDone}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

interface MonthGridProps {
  day: LocalDate
  today: LocalDate
  occurrences: ShownOccurrence[]
  onChoose: (day: LocalDate) => void
}

/** The month as a grid: a dot for each color of the events on that day. */
function MonthGrid({ day, today, occurrences, onChoose }: MonthGridProps) {
  const first = startOfWeek(startOfMonth(day))
  const last = addDays(startOfWeek(endOfMonth(day)), 6)
  const month = dateParts(day).month
  const days = daysBetweenInclusive(first, last)
  const thisYear = dateParts(today).year

  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-7 text-center">
        {WEEKDAY_SHORT.map((name) => (
          <span key={name} className="py-1 text-xs font-medium text-slate-500">
            {name}
          </span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-px rounded-lg bg-slate-200 ring-1 ring-slate-200">
        {days.map((cell) => {
          const items = onDay(occurrences, cell)
          const dots = dotColors(items)
          const outside = dateParts(cell).month !== month
          const chosen = cell === day
          const count =
            items.length === 0
              ? 'nessun evento'
              : items.length === 1
                ? '1 evento'
                : `${items.length} eventi`
          return (
            <li key={cell} className="bg-white first:rounded-tl-lg">
              <button
                type="button"
                aria-pressed={chosen}
                aria-label={`${dayTitle(cell, thisYear)}${cell === today ? ', oggi' : ''}: ${count}`}
                onClick={() => onChoose(cell)}
                className={`flex min-h-12 w-full flex-col items-center gap-1 py-1 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none focus-visible:ring-inset ${
                  chosen ? 'bg-teal-50' : 'hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full text-sm ${
                    cell === today
                      ? 'bg-teal-700 font-semibold text-white'
                      : outside
                        ? 'text-slate-400'
                        : 'text-slate-800'
                  } ${chosen && cell !== today ? 'ring-2 ring-teal-700' : ''}`}
                >
                  {dateParts(cell).day}
                </span>
                <span className="flex h-2 gap-0.5">
                  {dots.map((color) => (
                    <span
                      key={color}
                      className={`size-1.5 rounded-full ${colorBackground(color)}`}
                    />
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface QuickPickProps {
  /** The calendars the filter shows. */
  calendars: readonly Calendar[]
  pick: string | null
  onPick: (calendarId: string | null) => void
}

const pickButton =
  'flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium ring-1 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none'

/** "Tutti" or one calendar only, with one tap (the filter stays as it is). */
function QuickPick({ calendars, pick, onPick }: QuickPickProps) {
  const ordered = sortCategories(calendars)
  // With one calendar or none there is nothing to choose
  if (ordered.length < 2) return null
  const style = (pressed: boolean) =>
    `${pickButton} ${
      pressed
        ? 'bg-teal-700 text-white ring-teal-700'
        : 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50'
    }`
  return (
    <div
      role="group"
      aria-label="Calendari da vedere"
      className="flex flex-wrap gap-2"
    >
      <button
        type="button"
        aria-pressed={pick === null}
        onClick={() => onPick(null)}
        className={style(pick === null)}
      >
        Tutti
      </button>
      {ordered.map((calendar) => (
        <button
          key={calendar.id}
          type="button"
          aria-pressed={pick === calendar.id}
          onClick={() => onPick(calendar.id)}
          className={`${style(pick === calendar.id)} max-w-full`}
        >
          <span aria-hidden="true">{calendar.icon}</span>
          <span className="min-w-0 wrap-break-word">{calendar.name}</span>
        </button>
      ))}
    </div>
  )
}

interface CalendarFilterProps {
  calendars: readonly Calendar[]
  hidden: string[]
  setHidden: (hidden: string[]) => Promise<void>
}

/** Which calendars are shown; the choice is saved in the account. */
function CalendarFilter({ calendars, hidden, setHidden }: CalendarFilterProps) {
  const online = useOnline()
  const [failure, setFailure] = useState<string>()
  const titleId = useId()
  const ordered = sortCategories(calendars)
  const hiddenCount = ordered.filter((c) => hidden.includes(c.id)).length

  async function toggle(id: string, show: boolean) {
    setFailure(undefined)
    const next = show ? hidden.filter((other) => other !== id) : [...hidden, id]
    try {
      await setHidden(next)
    } catch (caught) {
      setFailure(errorMessage(caught))
    }
  }

  if (ordered.length === 0) return null

  return (
    <details className="rounded-lg ring-1 ring-slate-200">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
        {hiddenCount === 0
          ? 'Calendari: tutti visibili'
          : `Calendari: ${hiddenCount} ${hiddenCount === 1 ? 'nascosto' : 'nascosti'}`}
      </summary>
      <fieldset
        aria-labelledby={titleId}
        disabled={!online}
        className="flex flex-col gap-1 px-2 pb-2"
      >
        <legend id={titleId} className="sr-only">
          Calendari da mostrare
        </legend>
        {ordered.map((calendar) => (
          <label
            key={calendar.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-slate-50"
          >
            <input
              type="checkbox"
              checked={!hidden.includes(calendar.id)}
              onChange={(event) =>
                void toggle(calendar.id, event.target.checked)
              }
              className="size-5 shrink-0 accent-teal-700"
            />
            <span
              aria-hidden="true"
              className={`size-3 shrink-0 rounded-full ${colorBackground(calendar.color)}`}
            />
            <span aria-hidden="true">{calendar.icon}</span>
            <span className="min-w-0 wrap-break-word">{calendar.name}</span>
          </label>
        ))}
        {!online && (
          <p className="px-2 text-sm text-slate-600">
            Serve la connessione per cambiare il filtro.
          </p>
        )}
        {failure && <Notice kind="error">{failure}</Notice>}
      </fieldset>
    </details>
  )
}
