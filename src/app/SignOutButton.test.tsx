// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import { SignOutButton } from './SignOutButton.tsx'

const mocks = vi.hoisted(() => ({ signOut: vi.fn(), queueSize: vi.fn() }))
vi.mock('@/data/authRepo.ts', () => ({
  authRepo: { signOut: mocks.signOut },
}))
vi.mock('@/data/local/localStore.ts', () => ({
  localStore: { forUser: () => ({ queueSize: mocks.queueSize }) },
}))

const USER = '11111111-1111-4111-8111-111111111111'

function setOnline(online: boolean) {
  Object.defineProperty(globalThis.navigator, 'onLine', {
    configurable: true,
    get: () => online,
  })
  globalThis.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

const esci = () => screen.getByRole('button', { name: 'Esci' })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.signOut.mockResolvedValue(undefined)
  mocks.queueSize.mockResolvedValue(0)
})
afterEach(() => {
  cleanup()
  setOnline(true)
})

describe('SignOutButton', () => {
  it('with nothing waiting it signs out at once', async () => {
    render(<SignOutButton userId={USER} look="menu" />)
    await userEvent.click(esci())
    expect(mocks.signOut).toHaveBeenCalledOnce()
  })

  it('with changes waiting it asks first; "Resta" keeps everything', async () => {
    mocks.queueSize.mockResolvedValue(3)
    render(<SignOutButton userId={USER} look="button" />)
    await userEvent.click(esci())
    const confirm = screen.getByRole('group', { name: 'Conferma: esci' })
    expect(confirm.textContent).toContain(
      'Ci sono 3 modifiche alle liste non ancora inviate: uscendo si perdono.',
    )
    expect(mocks.signOut).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Resta' }))
    expect(screen.queryByRole('group')).toBeNull()

    await userEvent.click(esci())
    await userEvent.click(
      screen.getByRole('button', { name: 'Esci lo stesso' }),
    )
    expect(mocks.signOut).toHaveBeenCalledOnce()
  })

  it('without a connection it explains that it cannot sign out', async () => {
    render(<SignOutButton userId={USER} look="menu" />)
    act(() => setOnline(false))
    await userEvent.click(esci())
    expect(screen.getByRole('alert').textContent).toBe(
      'Per uscire serve la connessione.',
    )
    expect(mocks.signOut).not.toHaveBeenCalled()
  })

  it('a failed sign-out shows why', async () => {
    mocks.signOut.mockRejectedValue(new DataError('network'))
    render(<SignOutButton userId={USER} look="button" />)
    await userEvent.click(esci())
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Connessione assente/,
    )
  })
})
