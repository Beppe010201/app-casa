// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SettingsScreen } from './SettingsScreen.tsx'

afterEach(cleanup)

const links = () =>
  screen.getAllByRole('link').map((link) => link.getAttribute('href'))

describe('SettingsScreen', () => {
  it('an owner sees every page, Invita last', () => {
    render(<SettingsScreen isOwner />)
    expect(links()).toEqual([
      '#/impostazioni/profilo',
      '#/impostazioni/casa',
      '#/impostazioni/categorie',
      '#/impostazioni/prodotti',
      '#/impostazioni/calendari',
      '#/impostazioni/differenziata',
      '#/impostazioni/spese',
      '#/impostazioni/modelli',
      '#/impostazioni/invita',
    ])
  })

  it('anyone else does not see Invita', () => {
    render(<SettingsScreen isOwner={false} />)
    expect(links()).toEqual([
      '#/impostazioni/profilo',
      '#/impostazioni/casa',
      '#/impostazioni/categorie',
      '#/impostazioni/prodotti',
      '#/impostazioni/calendari',
      '#/impostazioni/differenziata',
      '#/impostazioni/spese',
      '#/impostazioni/modelli',
    ])
  })
})
