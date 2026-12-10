// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialShoppingState } from './shoppingState.ts'
import { ShoppingStatus } from './ShoppingStatus.tsx'
import { LIST_ID, T } from './testing/fixtures.ts'

afterEach(cleanup)

const IDLE = { pending: [], sending: false, retrying: false }

describe('ShoppingStatus', () => {
  it('shows the changes waiting and the ones the server could not take, closed with "Ok"', async () => {
    const dismiss = vi.fn()
    render(
      <ShoppingStatus
        state={{ ...initialShoppingState, realtime: 'live' }}
        reload={vi.fn()}
        sync={{
          ...IDLE,
          retrying: true,
          pending: [
            {
              seq: 1,
              operation: {
                kind: 'item.remove',
                id: 'i1',
                listId: LIST_ID,
              },
              queuedAt: T,
              attempts: 1,
            },
          ],
        }}
        discarded={[{ reason: 'unreadable', count: 2 }]}
        onDismissDiscarded={dismiss}
      />,
    )
    expect(
      screen.getByText('1 modifica in attesa di invio: riprovo da solo.'),
    ).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(
      /2 modifiche salvate da una versione precedente/,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ok' }))
    expect(dismiss).toHaveBeenCalledOnce()
  })

  it('nothing to say when everything is in order', () => {
    const { container } = render(
      <ShoppingStatus
        state={{ ...initialShoppingState, realtime: 'live' }}
        reload={vi.fn()}
        sync={IDLE}
        discarded={[]}
        onDismissDiscarded={vi.fn()}
      />,
    )
    expect(container.textContent).toBe('')
  })
})
