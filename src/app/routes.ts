// Navigation with the address after "#" (e.g. #/spesa/<id>): each screen has its
// own address, so the phone's Back button returns to the previous screen instead
// of closing the app. No library: a few lines, the CSP does not change.

import { isMonthKey, type MonthKey } from '@/lib/expenses/summary.ts'
import { isLocalDate, type LocalDate } from '@/lib/recurrence/localDate.ts'

/** Views of the Calendars section. */
export type CalendarView = 'agenda' | 'month' | 'week'

export type Route =
  | { name: 'lists' }
  | { name: 'list'; listId: string }
  /** Custom fields of the items of a list */
  | { name: 'listFields'; listId: string }
  | { name: 'settings' }
  | { name: 'profile' }
  | { name: 'house' }
  | { name: 'invite' }
  | { name: 'categories' }
  | { name: 'products' }
  | { name: 'templates' }
  | { name: 'calendars' }
  /** Custom fields of the events of a calendar */
  | { name: 'calendarFields'; calendarId: string }
  /** date: the day shown (null = today) */
  | { name: 'calendar'; view: CalendarView; date: LocalDate | null }
  /** key: the occurrence opened (null = the first one) */
  | { name: 'event'; eventId: string; key: LocalDate | null }
  | { name: 'newEvent'; date: LocalDate | null }
  /** The Differenziata section: upcoming collections, one type, its rules. */
  | { name: 'waste' }
  | { name: 'wasteType'; typeId: string }
  | { name: 'newWasteRule'; typeId: string }
  | { name: 'wasteEvent'; eventId: string; key: LocalDate | null }
  | { name: 'wasteTypes' }
  /** Projects: the list, one project, a new one. */
  | { name: 'projects' }
  | { name: 'project'; eventId: string }
  | { name: 'newProject' }
  /** Expenses: a month (null = the current one), the months, one, a new one. */
  | { name: 'expenses'; month: MonthKey | null }
  | { name: 'expenseMonths' }
  | { name: 'expense'; expenseId: string }
  /** copyOf: the expense copied ("Copia"), or null */
  | { name: 'newExpense'; copyOf: string | null }
  | { name: 'expenseCategories' }

/** The screen shown when the address is empty or unknown. */
export const HOME_ROUTE: Route = { name: 'lists' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SETTINGS_PAGES: Record<string, Route> = {
  profilo: { name: 'profile' },
  casa: { name: 'house' },
  invita: { name: 'invite' },
  categorie: { name: 'categories' },
  prodotti: { name: 'products' },
  modelli: { name: 'templates' },
  calendari: { name: 'calendars' },
  differenziata: { name: 'wasteTypes' },
  spese: { name: 'expenseCategories' },
}

const VIEW_SLUGS: Record<string, CalendarView> = {
  agenda: 'agenda',
  mese: 'month',
  settimana: 'week',
}

const SLUG_OF_VIEW: Record<CalendarView, string> = {
  agenda: 'agenda',
  month: 'mese',
  week: 'settimana',
}

/** "#/calendari/…": views, events and new events. */
function parseCalendar(parts: string[]): Route {
  const [page, first, second, ...rest] = parts
  if (rest.length > 0) return HOME_ROUTE
  if (page === undefined)
    return { name: 'calendar', view: 'agenda', date: null }
  const date = (value: string | undefined) =>
    value === undefined ? null : isLocalDate(value) ? value : undefined
  if (page === 'evento') {
    if (first === undefined || !UUID.test(first)) return HOME_ROUTE
    const key = date(second)
    return key === undefined
      ? HOME_ROUTE
      : { name: 'event', eventId: first.toLowerCase(), key }
  }
  if (page === 'nuovo') {
    const day = date(first)
    return day === undefined || second !== undefined
      ? HOME_ROUTE
      : { name: 'newEvent', date: day }
  }
  if (!Object.hasOwn(VIEW_SLUGS, page) || second !== undefined)
    return HOME_ROUTE
  const day = date(first)
  return day === undefined
    ? HOME_ROUTE
    : { name: 'calendar', view: VIEW_SLUGS[page]!, date: day }
}

/** "#/differenziata/…": overview, a type, a new rule, a collection. */
function parseWaste(parts: string[]): Route {
  const [page, id, extra, ...rest] = parts
  if (rest.length > 0) return HOME_ROUTE
  if (page === undefined) return { name: 'waste' }
  if (id === undefined || !UUID.test(id)) return HOME_ROUTE
  const uuid = id.toLowerCase()
  if (page === 'tipo') {
    if (extra === undefined) return { name: 'wasteType', typeId: uuid }
    return extra === 'nuova-regola'
      ? { name: 'newWasteRule', typeId: uuid }
      : HOME_ROUTE
  }
  if (page === 'raccolta') {
    if (extra === undefined)
      return { name: 'wasteEvent', eventId: uuid, key: null }
    return isLocalDate(extra)
      ? { name: 'wasteEvent', eventId: uuid, key: extra }
      : HOME_ROUTE
  }
  return HOME_ROUTE
}

/** "#/spese/…": a month, the months, one expense, a new one. */
function parseExpenses(parts: string[]): Route {
  const [page, id, ...rest] = parts
  if (rest.length > 0) return HOME_ROUTE
  if (page === undefined) return { name: 'expenses', month: null }
  if (page === 'mesi') {
    return id === undefined ? { name: 'expenseMonths' } : HOME_ROUTE
  }
  if (page === 'nuova') {
    if (id === undefined) return { name: 'newExpense', copyOf: null }
    return UUID.test(id)
      ? { name: 'newExpense', copyOf: id.toLowerCase() }
      : HOME_ROUTE
  }
  if (page === 'spesa') {
    return id !== undefined && UUID.test(id)
      ? { name: 'expense', expenseId: id.toLowerCase() }
      : HOME_ROUTE
  }
  return id === undefined && isMonthKey(page)
    ? { name: 'expenses', month: page }
    : HOME_ROUTE
}

/** "#/spesa/<id>" → the route; anything unknown → HOME_ROUTE. */
export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '')
  const [section, page, ...rest] = parts
  if (section === 'calendari') return parseCalendar(parts.slice(1))
  if (section === 'differenziata') return parseWaste(parts.slice(1))
  if (section === 'spese') return parseExpenses(parts.slice(1))
  if (section === 'progetti') {
    if (rest.length > 0) return HOME_ROUTE
    if (page === undefined) return { name: 'projects' }
    if (page === 'nuovo') return { name: 'newProject' }
    return UUID.test(page)
      ? { name: 'project', eventId: page.toLowerCase() }
      : HOME_ROUTE
  }
  // "#/spesa/<id>/campi" and "#/impostazioni/calendari/<id>/campi"
  if (section === 'spesa' && rest.length === 1 && rest[0] === 'campi') {
    return page !== undefined && UUID.test(page)
      ? { name: 'listFields', listId: page.toLowerCase() }
      : HOME_ROUTE
  }
  if (
    section === 'impostazioni' &&
    page === 'calendari' &&
    rest.length === 2 &&
    rest[1] === 'campi'
  ) {
    return UUID.test(rest[0]!)
      ? { name: 'calendarFields', calendarId: rest[0]!.toLowerCase() }
      : HOME_ROUTE
  }
  if (rest.length > 0) return HOME_ROUTE
  switch (section) {
    case 'spesa':
      if (page === undefined) return { name: 'lists' }
      return UUID.test(page)
        ? { name: 'list', listId: page.toLowerCase() }
        : HOME_ROUTE
    case 'impostazioni':
      if (page === undefined) return { name: 'settings' }
      return Object.hasOwn(SETTINGS_PAGES, page)
        ? SETTINGS_PAGES[page]!
        : HOME_ROUTE
    default:
      return HOME_ROUTE
  }
}

/** The address of a route, e.g. "#/spesa/<id>". */
export function hashOf(route: Route): string {
  switch (route.name) {
    case 'lists':
      return '#/spesa'
    case 'list':
      return `#/spesa/${route.listId}`
    case 'listFields':
      return `#/spesa/${route.listId}/campi`
    case 'settings':
      return '#/impostazioni'
    case 'profile':
      return '#/impostazioni/profilo'
    case 'house':
      return '#/impostazioni/casa'
    case 'invite':
      return '#/impostazioni/invita'
    case 'categories':
      return '#/impostazioni/categorie'
    case 'products':
      return '#/impostazioni/prodotti'
    case 'templates':
      return '#/impostazioni/modelli'
    case 'calendars':
      return '#/impostazioni/calendari'
    case 'calendarFields':
      return `#/impostazioni/calendari/${route.calendarId}/campi`
    case 'calendar': {
      const base = `#/calendari/${SLUG_OF_VIEW[route.view]}`
      if (route.date !== null) return `${base}/${route.date}`
      return route.view === 'agenda' ? '#/calendari' : base
    }
    case 'event':
      return route.key === null
        ? `#/calendari/evento/${route.eventId}`
        : `#/calendari/evento/${route.eventId}/${route.key}`
    case 'newEvent':
      return route.date === null
        ? '#/calendari/nuovo'
        : `#/calendari/nuovo/${route.date}`
    case 'waste':
      return '#/differenziata'
    case 'wasteType':
      return `#/differenziata/tipo/${route.typeId}`
    case 'newWasteRule':
      return `#/differenziata/tipo/${route.typeId}/nuova-regola`
    case 'wasteEvent':
      return route.key === null
        ? `#/differenziata/raccolta/${route.eventId}`
        : `#/differenziata/raccolta/${route.eventId}/${route.key}`
    case 'wasteTypes':
      return '#/impostazioni/differenziata'
    case 'projects':
      return '#/progetti'
    case 'project':
      return `#/progetti/${route.eventId}`
    case 'newProject':
      return '#/progetti/nuovo'
    case 'expenses':
      return route.month === null ? '#/spese' : `#/spese/${route.month}`
    case 'expenseMonths':
      return '#/spese/mesi'
    case 'expense':
      return `#/spese/spesa/${route.expenseId}`
    case 'newExpense':
      return route.copyOf === null
        ? '#/spese/nuova'
        : `#/spese/nuova/${route.copyOf}`
    case 'expenseCategories':
      return '#/impostazioni/spese'
  }
}

/** Main sections of the menu (each with its icon in NavMenu). */
export type Section =
  'shopping' | 'calendar' | 'projects' | 'waste' | 'expenses' | 'settings'

export function sectionOf(route: Route): Section {
  switch (route.name) {
    case 'lists':
    case 'list':
    case 'listFields':
      return 'shopping'
    case 'calendar':
    case 'event':
    case 'newEvent':
      return 'calendar'
    case 'waste':
    case 'wasteType':
    case 'newWasteRule':
    case 'wasteEvent':
      return 'waste'
    case 'projects':
    case 'project':
    case 'newProject':
      return 'projects'
    case 'expenses':
    case 'expenseMonths':
    case 'expense':
    case 'newExpense':
      return 'expenses'
    case 'expenseCategories':
    case 'wasteTypes':
    case 'settings':
    case 'profile':
    case 'house':
    case 'invite':
    case 'categories':
    case 'products':
    case 'templates':
    case 'calendars':
    case 'calendarFields':
      return 'settings'
  }
}

/** Title of the page, shown at the top and read by screen readers. */
export function titleOf(route: Route): string {
  switch (route.name) {
    case 'lists':
    case 'list':
      return 'Spesa'
    case 'listFields':
      return 'Campi delle voci'
    case 'calendarFields':
      return 'Campi degli eventi'
    case 'settings':
      return 'Impostazioni'
    case 'profile':
      return 'Profilo'
    case 'house':
      return 'Casa'
    case 'invite':
      return 'Invita'
    case 'categories':
      return 'Categorie'
    case 'products':
      return 'Prodotti frequenti'
    case 'templates':
      return 'Modelli'
    case 'calendars':
      return 'Calendari'
    case 'calendar':
      return 'Calendari'
    case 'event':
      return 'Evento'
    case 'newEvent':
      return 'Nuovo evento'
    case 'waste':
    case 'wasteType':
    case 'wasteTypes':
      return 'Differenziata'
    case 'newWasteRule':
      return 'Nuova regola'
    case 'wasteEvent':
      return 'Raccolta'
    case 'projects':
      return 'Progetti'
    case 'project':
      return 'Progetto'
    case 'newProject':
      return 'Nuovo progetto'
    case 'expenses':
      return 'Spese'
    case 'expenseMonths':
      return 'Spese per mese'
    case 'expense':
      return 'Modifica spesa'
    case 'newExpense':
      return 'Nuova spesa'
    case 'expenseCategories':
      return 'Categorie delle spese'
  }
}
