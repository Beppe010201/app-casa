import { useEffect, useMemo, useState } from 'react'
import { hashOf, parseHash, type Route } from './routes.ts'

/** The current route; follows the address (links, Back and Forward buttons). */
export function useRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return useMemo(() => parseHash(hash), [hash])
}

/**
 * Goes to a route. With replace the current address is overwritten, so Back
 * does not return to it (e.g. after deleting the list on screen).
 */
export function navigate(route: Route, { replace = false } = {}): void {
  const hash = hashOf(route)
  if (replace) window.location.replace(hash)
  else window.location.hash = hash
}
