// Navigation with the address after "#" (e.g. #/spesa/<id>): each screen has its
// own address, so the phone's Back button returns to the previous screen instead
// of closing the app. No library: a few lines, the CSP does not change.

export type Route =
  | { name: 'lists' }
  | { name: 'list'; listId: string }
  | { name: 'house' }
  | { name: 'profile' }
  | { name: 'invite' }

/** The screen shown when the address is empty or unknown. */
export const HOME_ROUTE: Route = { name: 'lists' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** "#/spesa/<id>" → the route; anything unknown → HOME_ROUTE. */
export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '')
  const [section, id, ...rest] = parts
  if (rest.length > 0) return HOME_ROUTE
  switch (section) {
    case 'spesa':
      if (id === undefined) return { name: 'lists' }
      return UUID.test(id)
        ? { name: 'list', listId: id.toLowerCase() }
        : HOME_ROUTE
    case 'casa':
      return id === undefined ? { name: 'house' } : HOME_ROUTE
    case 'profilo':
      return id === undefined ? { name: 'profile' } : HOME_ROUTE
    case 'invita':
      return id === undefined ? { name: 'invite' } : HOME_ROUTE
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
    case 'house':
      return '#/casa'
    case 'profile':
      return '#/profilo'
    case 'invite':
      return '#/invita'
  }
}
