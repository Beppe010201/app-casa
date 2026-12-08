// Safety net for unexpected errors while a page is drawn or starts (like the
// fault handling of a PLC: one block in error shows an alarm, the rest keeps
// running). Errors after a click or a save are handled where they happen,
// with their own messages.
//
// On screen only a plain Italian message and "Ricarica": never technical
// details. The error goes to the browser console only, sent nowhere.

import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
  /** When it changes (e.g. another page is opened) the content is tried again. */
  resetKey?: string
  /** page: inside the layout; app: the whole screen. */
  variant?: 'page' | 'app'
}

interface ErrorBoundaryState {
  failed: boolean
  failedKey: string | undefined
}

function Fallback({ variant }: { variant: 'page' | 'app' }) {
  const box = (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-lg bg-red-50 p-4 text-red-900 ring-1 ring-red-200"
    >
      <p className="font-medium">
        Questa pagina si è bloccata per un errore imprevisto.
      </p>
      <p className="text-sm">I dati salvati non sono stati toccati.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        Ricarica
      </button>
    </div>
  )
  return variant === 'app' ? (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 text-slate-900">
      <div className="w-full max-w-md">{box}</div>
    </main>
  ) : (
    box
  )
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { failed: false, failedKey: undefined }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    // Remember on which page it failed; a new page clears the error
    if (state.failed && state.failedKey === undefined) {
      return { failedKey: props.resetKey ?? '' }
    }
    if (state.failed && state.failedKey !== (props.resetKey ?? '')) {
      return { failed: false, failedKey: undefined }
    }
    return null
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // Console only: useful to us, never on screen
    console.error('Errore imprevisto nella pagina', error, info.componentStack)
  }

  render() {
    return this.state.failed ? (
      <Fallback variant={this.props.variant ?? 'page'} />
    ) : (
      this.props.children
    )
  }
}
