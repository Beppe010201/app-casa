// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MobileMenu } from './MobileMenu.tsx'
import { NavMenu } from './NavMenu.tsx'
import type { Route } from './routes.ts'

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), signOut: vi.fn() }))
vi.mock('./useRoute.ts', () => ({ navigate: mocks.navigate }))
vi.mock('@/data/authRepo.ts', () => ({
  authRepo: { signOut: mocks.signOut },
}))

const MENU = {
  householdName: 'Casa prova',
  displayName: 'Uno',
  userId: '11111111-1111-4111-8111-111111111111',
}

let pushState: ReturnType<typeof vi.spyOn>
let back: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  window.location.hash = '#/spesa'
  pushState = vi.spyOn(window.history, 'pushState')
  // As in a browser: going back fires popstate
  back = vi
    .spyOn(window.history, 'back')
    .mockImplementation(() =>
      window.dispatchEvent(new PopStateEvent('popstate')),
    )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderMenu(route: Route = { name: 'lists' }) {
  render(<MobileMenu route={route} {...MENU} />)
  const button = screen.getByRole('button', { name: 'Apri il menu' })
  const dialog = document.getElementById('mobile-menu') as HTMLDialogElement
  return { button, dialog }
}

describe('MobileMenu', () => {
  it('☰ opens the panel and adds a step to the history', async () => {
    const { button, dialog } = renderMenu()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(dialog.open).toBe(false)
    await userEvent.click(button)
    expect(dialog.open).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(pushState).toHaveBeenCalledOnce()
  })

  it('choosing a page closes the panel and replaces the menu step', async () => {
    const { button, dialog } = renderMenu({ name: 'lists' })
    await userEvent.click(button)
    await userEvent.click(screen.getByRole('link', { name: 'Impostazioni' }))
    expect(dialog.open).toBe(false)
    expect(mocks.navigate).toHaveBeenCalledWith(
      { name: 'settings' },
      { replace: true },
    )
    expect(back).not.toHaveBeenCalled()
  })

  it('choosing the page already shown only removes the menu step', async () => {
    const { button, dialog } = renderMenu({ name: 'lists' })
    await userEvent.click(button)
    await userEvent.click(screen.getByRole('link', { name: 'Spesa' }))
    expect(dialog.open).toBe(false)
    expect(back).toHaveBeenCalledOnce()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('✕ closes by going back, and the focus returns to ☰', async () => {
    const { button, dialog } = renderMenu()
    await userEvent.click(button)
    await userEvent.click(
      screen.getByRole('button', { name: 'Chiudi il menu' }),
    )
    expect(back).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(button)
  })

  it('the Back button closes the panel without changing page', async () => {
    const { button, dialog } = renderMenu()
    await userEvent.click(button)
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(dialog.open).toBe(false)
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('Esc and a tap outside close it by going back', async () => {
    const { button, dialog } = renderMenu()
    await userEvent.click(button)
    const esc = new Event('cancel', { cancelable: true })
    fireEvent(dialog, esc)
    expect(esc.defaultPrevented).toBe(true)
    expect(dialog.open).toBe(false)

    await userEvent.click(button)
    fireEvent.click(dialog)
    expect(back).toHaveBeenCalledTimes(2)
    expect(dialog.open).toBe(false)
  })

  it('a click inside the panel is not a tap outside', async () => {
    const { button, dialog } = renderMenu()
    await userEvent.click(button)
    fireEvent.click(screen.getByText('Casa prova'))
    expect(dialog.open).toBe(true)
    expect(back).not.toHaveBeenCalled()
  })
})

describe('NavMenu', () => {
  it('marks the current section, also on its sub-pages', () => {
    render(<NavMenu route={{ name: 'profile' }} {...MENU} />)
    expect(
      screen
        .getByRole('link', { name: 'Impostazioni' })
        .getAttribute('aria-current'),
    ).toBe('page')
    expect(
      screen.getByRole('link', { name: 'Spesa' }).getAttribute('aria-current'),
    ).toBeNull()
  })

  it('is a named navigation with real links (open in a new tab works)', () => {
    render(<NavMenu route={{ name: 'lists' }} {...MENU} />)
    expect(
      screen.getByRole('navigation', { name: 'Menu principale' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Spesa' }).getAttribute('href'),
    ).toBe('#/spesa')
    expect(
      screen.getByRole('link', { name: 'Impostazioni' }).getAttribute('href'),
    ).toBe('#/impostazioni')
  })

  it('shows the name and signs out', async () => {
    render(<NavMenu route={{ name: 'lists' }} {...MENU} />)
    expect(screen.getByText('Uno')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Esci' }))
    expect(mocks.signOut).toHaveBeenCalledOnce()
  })

  it('without the phone panel there is no close button', () => {
    render(<NavMenu route={{ name: 'lists' }} {...MENU} />)
    expect(screen.queryByRole('button', { name: 'Chiudi il menu' })).toBeNull()
  })
})
