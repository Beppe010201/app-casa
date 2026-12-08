// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary.tsx'

const SECRET_DETAIL = 'crypto.randomUUID is not a function'

function Broken(): never {
  throw new TypeError(SECRET_DETAIL)
}

function Page({ page }: { page: string }) {
  return (
    <div>
      <nav>Menu sempre visibile</nav>
      <ErrorBoundary resetKey={page}>
        {page === 'rotta' ? <Broken /> : <p>Contenuto di {page}</p>}
      </ErrorBoundary>
    </div>
  )
}

let consoleError: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  // React and the boundary write to the console: expected here
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('shows the content when nothing breaks', () => {
    render(<Page page="spesa" />)
    expect(screen.getByText('Contenuto di spesa')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a broken page shows a plain message and "Ricarica", the menu stays', () => {
    render(<Page page="rotta" />)
    expect(screen.getByRole('alert').textContent).toContain(
      'Questa pagina si è bloccata per un errore imprevisto.',
    )
    expect(screen.getByRole('button', { name: 'Ricarica' })).toBeTruthy()
    expect(screen.getByText('Menu sempre visibile')).toBeTruthy()
  })

  it('never shows technical details; they go to the console only', () => {
    render(<Page page="rotta" />)
    expect(document.body.textContent).not.toContain(SECRET_DETAIL)
    expect(document.body.textContent).not.toContain('TypeError')
    expect(consoleError).toHaveBeenCalled()
  })

  it('"Ricarica" reloads the page', async () => {
    const reload = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      reload,
    })
    render(<Page page="rotta" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ricarica' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('opening another page tries again', () => {
    const { rerender } = render(<Page page="rotta" />)
    expect(screen.getByRole('alert')).toBeTruthy()
    rerender(<Page page="impostazioni" />)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Contenuto di impostazioni')).toBeTruthy()
  })

  it('the whole-app variant fills the screen', () => {
    render(
      <ErrorBoundary variant="app">
        <Broken />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('main').contains(screen.getByRole('alert'))).toBe(
      true,
    )
  })
})
