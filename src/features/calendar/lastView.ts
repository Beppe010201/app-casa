// The calendar view seen last, so "‹ Calendario" on an event page goes back
// to the same view and day (kept in memory only, while the app is open).

import type { Route } from '@/app/routes.ts'

type ViewRoute = Extract<Route, { name: 'calendar' }>

let last: ViewRoute = { name: 'calendar', view: 'agenda', date: null }

export function rememberView(route: ViewRoute): void {
  last = route
}

export function lastView(): ViewRoute {
  return last
}
