interface NoticeProps {
  kind: 'error' | 'success'
  children: string
}

/** Message about the outcome of an action; read aloud by screen readers. */
export function Notice({ kind, children }: NoticeProps) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={`rounded-lg px-3 py-2 text-sm ${
        kind === 'error'
          ? 'bg-red-50 text-red-800 ring-1 ring-red-200'
          : 'bg-teal-50 text-teal-900 ring-1 ring-teal-200'
      }`}
    >
      {children}
    </p>
  )
}
