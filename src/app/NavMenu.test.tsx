// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NavMenu } from './NavMenu.tsx'

vi.mock('./SignOutButton.tsx', () => ({ SignOutButton: () => null }))

afterEach(cleanup)

const props = {
  route: { name: 'lists' } as const,
  householdName: 'Casa',
  displayName: 'Prova Uno',
  userId: '11111111-1111-4111-8111-111111111111',
}

describe('NavMenu', () => {
  it('has the Spese section', () => {
    render(<NavMenu {...props} />)
    expect(
      screen.getByRole('link', { name: 'Spese' }).getAttribute('href'),
    ).toBe('#/spese')
  })

  it('a budget to check puts a dot on Spese, read by screen readers', () => {
    render(<NavMenu {...props} alerts={['expenses']} />)
    expect(
      screen.getByRole('link', { name: 'Spese (da controllare)' }),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Spesa' })).toBeTruthy()
  })
})
