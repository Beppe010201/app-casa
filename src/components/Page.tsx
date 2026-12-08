import type { ReactNode } from 'react'

interface PageProps {
  title: string
  children: ReactNode
  footer?: ReactNode
  /** top: for screens whose height changes (lists), so they do not jump. */
  align?: 'center' | 'top'
}

/** Card used by every screen. */
export function Page({ title, children, footer, align = 'center' }: PageProps) {
  return (
    <main
      className={`flex min-h-dvh flex-col items-center gap-4 bg-slate-50 p-4 text-slate-900 ${
        align === 'center' ? 'justify-center' : 'justify-start'
      }`}
    >
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
        {children}
      </section>
      {footer}
    </main>
  )
}
