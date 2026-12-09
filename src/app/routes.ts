// Navigation with the address after "#" (e.g. #/spesa/<id>): each screen has its
// own address, so the phone's Back button returns to the previous screen instead
// of closing the app. No library: a few lines, the CSP does not change.

export type Route =
  | { name: 'lists' }
  | { name: 'list'; listId: string }
  | { name: 'settings' }
  | { name: 'profile' }
  | { name: 'house' }
  | { name: 'invite' }
  | { name: 'categories' }
  | { name: 'products' }
  | { name: 'templates' }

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
}

/** "#/spesa/<id>" → the route; anything unknown → HOME_ROUTE. */
export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '')
  const [section, page, ...rest] = parts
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
  }
}

/** Main sections of the menu (each with its icon in NavMenu). */
export type Section = 'shopping' | 'settings'

export function sectionOf(route: Route): Section {
  switch (route.name) {
    case 'lists':
    case 'list':
      return 'shopping'
    case 'settings':
    case 'profile':
    case 'house':
    case 'invite':
    case 'categories':
    case 'products':
    case 'templates':
      return 'settings'
  }
}

/** Title of the page, shown at the top and read by screen readers. */
export function titleOf(route: Route): string {
  switch (route.name) {
    case 'lists':
    case 'list':
      return 'Spesa'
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
  }
}
