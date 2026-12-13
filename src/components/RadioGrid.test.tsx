// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { RadioGrid } from './RadioGrid.tsx'

afterEach(cleanup)

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g']

function Grid({ initial = null }: { initial?: string | null }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <>
      <button type="button">prima</button>
      <RadioGrid
        label="Lettere"
        options={LETTERS}
        value={value}
        getKey={(letter) => letter}
        getLabel={(letter) => `Lettera ${letter}`}
        onChange={setValue}
        columns={3}
        className="grid grid-cols-3"
        renderOption={(letter) => letter}
        optionClassName={() => ''}
      />
      <button type="button">dopo</button>
      <output>{value ?? 'nessuna'}</output>
    </>
  )
}

const radio = (letter: string) =>
  screen.getByRole('radio', { name: `Lettera ${letter}` })

describe('RadioGrid', () => {
  it('is a named group of radios; only the chosen one is checked', () => {
    render(<Grid initial="c" />)
    expect(screen.getByRole('radiogroup', { name: 'Lettere' })).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(7)
    expect(radio('c').getAttribute('aria-checked')).toBe('true')
    expect(radio('a').getAttribute('aria-checked')).toBe('false')
  })

  it('Tab enters on the chosen option and leaves the grid in one step', async () => {
    render(<Grid initial="e" />)
    screen.getByRole('button', { name: 'prima' }).focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(radio('e'))
    await userEvent.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'dopo' }),
    )
  })

  it('with nothing chosen, Tab enters on the first', async () => {
    render(<Grid />)
    screen.getByRole('button', { name: 'prima' }).focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(radio('a'))
  })

  it('arrows move and choose; up/down by a row; Home/End to the ends', async () => {
    render(<Grid initial="a" />)
    radio('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('status').textContent).toBe('b')
    expect(document.activeElement).toBe(radio('b'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(radio('e'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(radio('g'))
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(document.activeElement).toBe(radio('c'))
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('status').textContent).toBe('g')
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('status').textContent).toBe('a')
  })

  it('up/down follow the rows on screen (fewer columns with large text)', async () => {
    render(<Grid initial="a" />)
    // Laid out in 2 columns instead of 3
    LETTERS.forEach((letter, index) => {
      const left = (index % 2) * 50
      const top = Math.floor(index / 2) * 50
      radio(letter).getBoundingClientRect = () =>
        ({ left, top, width: 44, height: 44, right: left + 44 }) as DOMRect
    })
    radio('a').focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(radio('c'))
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(document.activeElement).toBe(radio('f'))
    // Last row, only g (under e): from f down goes there, then up to e
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(radio('g'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(radio('g'))
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(radio('e'))
  })

  it('a click chooses', async () => {
    render(<Grid />)
    await userEvent.click(radio('d'))
    expect(radio('d').getAttribute('aria-checked')).toBe('true')
  })
})
