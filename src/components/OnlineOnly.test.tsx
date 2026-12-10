// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OnlineOnly } from './OnlineOnly.tsx'

/** Like airplane mode on and off. */
function setOnline(online: boolean) {
  Object.defineProperty(globalThis.navigator, 'onLine', {
    configurable: true,
    get: () => online,
  })
  globalThis.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

afterEach(() => {
  cleanup()
  setOnline(true)
})

function show() {
  render(
    <OnlineOnly what="modificare le categorie">
      <button type="button">Salva</button>
      <a href="#/impostazioni">Impostazioni</a>
    </OnlineOnly>,
  )
}

/**
 * The fieldset around the content. Browsers disable every control inside a
 * disabled fieldset (HTML standard); the test browser does not apply that
 * rule, so the test checks the fieldset itself.
 */
const area = () =>
  screen.getByRole('button', { name: 'Salva' }).closest('fieldset')!

describe('OnlineOnly', () => {
  it('with a connection: everything usable, no message', () => {
    show()
    expect(area().disabled).toBe(false)
    expect(screen.queryByText(/Serve la connessione/)).toBeNull()
  })

  it('without a connection: buttons disabled with the reason; it follows the connection', () => {
    show()
    act(() => setOnline(false))
    expect(area().disabled).toBe(true)
    expect(
      screen.getByText('Serve la connessione per modificare le categorie.'),
    ).toBeTruthy()
    // Links keep working
    expect(screen.getByRole('link', { name: 'Impostazioni' })).toBeTruthy()

    act(() => setOnline(true))
    expect(area().disabled).toBe(false)
  })
})
