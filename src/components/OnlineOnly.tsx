import type { ReactNode } from 'react'
import { useOnline } from '@/lib/useOnline.ts'

interface OnlineOnlyProps {
  /** What needs the connection, e.g. "modificare le categorie". */
  what: string
  children: ReactNode
  /** Layout of the content (a fieldset wraps it). */
  className?: string
}

/** The line shown without a connection. */
export function NeedsConnection({ what }: { what: string }) {
  const online = useOnline()
  return online ? null : (
    <p role="status" className="text-sm text-amber-800">
      {`Serve la connessione per ${what}.`}
    </p>
  )
}

/**
 * Without a connection the content stays visible, but every button and field
 * inside is disabled (a disabled fieldset), with one line that says why.
 * Links keep working.
 */
export function OnlineOnly({
  what,
  children,
  className = 'flex flex-col gap-4',
}: OnlineOnlyProps) {
  const online = useOnline()
  return (
    <>
      <NeedsConnection what={what} />
      <fieldset
        disabled={!online}
        className={`m-0 min-w-0 border-0 p-0 ${className}`}
      >
        {children}
      </fieldset>
    </>
  )
}
