import type { Route } from '@/app/routes.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { lastView } from './lastView.ts'

/** Where an event page goes back to, and the address of an event. */
export interface EventRoutes {
  back: Route
  backLabel: string
  event: (eventId: string, key: LocalDate | null) => Route
}

/** From the Calendars section: back to the view seen last. */
export function calendarRoutes(): EventRoutes {
  return {
    back: lastView(),
    backLabel: 'Calendario',
    event: (eventId, key) => ({ name: 'event', eventId, key }),
  }
}

/** From the Progetti section: back to the list of projects. */
export function projectRoutes(): EventRoutes {
  return {
    back: { name: 'projects' },
    backLabel: 'Progetti',
    event: (eventId) => ({ name: 'project', eventId }),
  }
}
