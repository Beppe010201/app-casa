import type { ReactNode } from 'react'

interface PageProps {
  title: string
  children: ReactNode
  footer?: ReactNode
}

/** Centered card used by the screens before the app (sign-in, first steps). */
export function Page({ title, children, footer }: PageProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-slate-50 p-4 text-slate-900">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
        {children}
      </section>
      {footer}
    </main>
  )
}
