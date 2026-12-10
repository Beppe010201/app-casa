// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EmojiPicker } from './EmojiPicker.tsx'

const onSubmit = vi.fn((event: Event) => event.preventDefault())

/** Inside a form, to check that Enter never saves the whole form. */
function Harness({
  start = '',
  firstGroup,
}: {
  start?: string
  firstGroup?: 'food-home' | 'calendar'
}) {
  const [value, setValue] = useState(start)
  return (
    <form
      onSubmit={(event) => onSubmit(event.nativeEvent)}
      aria-label="Categoria"
    >
      <EmojiPicker value={value} onChange={setValue} firstGroup={firstGroup} />
    </form>
  )
}

const radios = () => screen.queryAllByRole('radio')
const chosen = () =>
  radios().find((radio) => radio.getAttribute('aria-checked') === 'true')

afterEach(() => {
  cleanup()
  onSubmit.mockClear()
})

describe('EmojiPicker', () => {
  it('search by Italian name narrows the grid; a tap chooses', async () => {
    render(<Harness />)
    expect(screen.getByText('Nessuna emoji scelta')).toBeTruthy()
    const all = radios().length
    await userEvent.type(screen.getByLabelText('Cerca'), 'pane')
    expect(radios().length).toBeGreaterThan(0)
    expect(radios().length).toBeLessThan(all)
    const first = radios()[0]!
    await userEvent.click(first)
    expect(chosen()).toBe(first)
    expect(screen.getByText(/^Scelta: /)).toBeTruthy()
  })

  it('no match: says to type or paste it', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByLabelText('Cerca'), 'zzzz')
    expect(radios()).toHaveLength(0)
    expect(screen.getByText(/puoi scriverla o incollarla/)).toBeTruthy()
  })

  it('a pasted emoji is used with Enter, without saving the form', async () => {
    render(<Harness />)
    const typed = screen.getByLabelText("Oppure scrivi o incolla un'emoji")
    await userEvent.click(typed)
    await userEvent.paste('🦄')
    await userEvent.keyboard('{Enter}')
    expect(screen.getByText('Scelta: 🦄')).toBeTruthy()
    expect((typed as HTMLInputElement).value).toBe('')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('text that is not one emoji is refused', async () => {
    render(<Harness start="🥛" />)
    await userEvent.type(
      screen.getByLabelText("Oppure scrivi o incolla un'emoji"),
      'ab',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Usa' }))
    expect(screen.getByText('Scrivi una sola emoji')).toBeTruthy()
    // The emoji chosen before stays
    expect(chosen()?.textContent).toBe('🥛')
  })

  it('categories show food and household first, calendars their own group', () => {
    render(<Harness />)
    expect(radios()[0]?.textContent).toBe('🍎')
    cleanup()
    render(<Harness firstGroup="calendar" />)
    expect(radios()[0]?.textContent).toBe('📅')
    expect(
      (screen.getByLabelText('Cerca') as HTMLInputElement).placeholder,
    ).toBe('Es. medico, auto, compleanno')
  })

  it('Italian words of the calendar group: one result per emoji', async () => {
    render(<Harness firstGroup="calendar" />)
    await userEvent.type(screen.getByLabelText('Cerca'), 'compleanno')
    expect(radios().map((radio) => radio.textContent)).toEqual(['🎂'])
    await userEvent.clear(screen.getByLabelText('Cerca'))
    // Found also with the word of the food group ("torta")
    await userEvent.type(screen.getByLabelText('Cerca'), 'torta')
    expect(radios().map((radio) => radio.textContent)).toContain('🎂')
  })

  it('Enter in the search does not save the form', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByLabelText('Cerca'), 'pane{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
