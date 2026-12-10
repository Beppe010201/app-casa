import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  globalThis.addEventListener?.('online', onChange)
  globalThis.addEventListener?.('offline', onChange)
  return () => {
    globalThis.removeEventListener?.('online', onChange)
    globalThis.removeEventListener?.('offline', onChange)
  }
}

const isOnline = () => globalThis.navigator?.onLine ?? true

/**
 * False when the device itself says it has no connection (e.g. airplane
 * mode). With a weak signal it may still say true: then the actions are
 * tried and show the usual connection error.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true)
}
