// The quick choice above the views: "Tutti" or one calendar only. Kept in
// memory only, while the app is open (like lastView): opening an event and
// coming back keeps it; the filter saved in the account does not change.

import type { Calendar } from '@/data/types.ts'

let picked: string | null = null

export function rememberPick(calendarId: string | null): void {
  picked = calendarId
}

export function lastPick(): string | null {
  return picked
}

/**
 * The calendars to leave out of the views: the ones hidden by the filter and,
 * with one calendar picked, all the others. A pick no longer among the visible
 * calendars (hidden or deleted meanwhile) counts as "Tutti".
 */
export function hiddenWithPick(
  calendars: readonly Calendar[],
  hidden: readonly string[],
  pick: string | null,
): string[] {
  if (pick === null || !visibleCalendars(calendars, hidden).includes(pick)) {
    return [...hidden]
  }
  return calendars.map((calendar) => calendar.id).filter((id) => id !== pick)
}

/** Ids of the calendars the filter shows. */
export function visibleCalendars(
  calendars: readonly Calendar[],
  hidden: readonly string[],
): string[] {
  return calendars
    .map((calendar) => calendar.id)
    .filter((id) => !hidden.includes(id))
}
