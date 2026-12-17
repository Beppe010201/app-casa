// What deleting a calendar does to its events (same rule as the database,
// migration 11): a SHARED calendar keeps its projects, which stay without a
// calendar with their sections and items; a PRIVATE one deletes them too, so
// they never become visible to the other member. Ordinary events always go.

import type { Calendar, CalendarEvent } from '@/data/types.ts'

export interface CalendarDeleteCounts {
  /** Events deleted with the calendar (projects included, if private). */
  removed: number
  /** Of those, projects (private calendar only). */
  removedProjects: number
  /** Projects that stay, without a calendar (shared calendar only). */
  kept: number
}

export function calendarDeleteCounts(
  calendar: Pick<Calendar, 'id' | 'visibility'>,
  events: readonly Pick<CalendarEvent, 'calendarId' | 'isProject'>[],
): CalendarDeleteCounts {
  const own = events.filter((event) => event.calendarId === calendar.id)
  const projects = own.filter((event) => event.isProject).length
  const shared = calendar.visibility === 'shared'
  return {
    removed: own.length - (shared ? projects : 0),
    removedProjects: shared ? 0 : projects,
    kept: shared ? projects : 0,
  }
}

/** The sentences of the delete confirmation, after "Eliminare …?". */
export function calendarDeleteText(counts: CalendarDeleteCounts): string {
  const { removed, removedProjects, kept } = counts
  const parts: string[] = []
  if (removed === 0 && kept === 0) return 'Non contiene eventi.'
  if (removed === 1) parts.push('Verrà eliminato anche il suo evento.')
  else if (removed > 1)
    parts.push(`Verranno eliminati anche i suoi ${removed} eventi.`)
  else parts.push('Nessun evento verrà eliminato.')
  if (removedProjects === 1) {
    parts.push(
      'È un calendario personale: anche il progetto viene eliminato, con sezioni e voci.',
    )
  } else if (removedProjects > 1) {
    parts.push(
      `È un calendario personale: anche i ${removedProjects} progetti vengono eliminati, con sezioni e voci.`,
    )
  }
  if (kept === 1) {
    parts.push('Il suo progetto resta, senza calendario, con sezioni e voci.')
  } else if (kept > 1) {
    parts.push(
      `I suoi ${kept} progetti restano, senza calendario, con sezioni e voci.`,
    )
  }
  return parts.join(' ')
}
