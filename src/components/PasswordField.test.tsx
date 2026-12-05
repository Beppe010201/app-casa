// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type FormEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PasswordField } from './PasswordField.tsx'
import { TextField } from './TextField.tsx'

afterEach(cleanup)

/** A small form like the app's: one or more password fields and a submit button. */
function Form({
  labels = ['Password'],
  onSubmit = () => {},
  error,
  hint,
}: {
  labels?: string[]
  onSubmit?: (typeAtSubmit: string[]) => void
  error?: string
  hint?: string
}) {
  const [values, setValues] = useState(labels.map(() => ''))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const inputs = event.currentTarget.querySelectorAll('input')
    onSubmit(Array.from(inputs, (input) => input.type))
  }
  return (
    <form onSubmit={submit}>
      {labels.map((label, i) => (
        <PasswordField
          key={label}
          label={label}
          autoComplete={i === 0 ? 'current-password' : 'new-password'}
          name={`field${i}`}
          value={values[i]!}
          onChange={(v) =>
            setValues((old) => old.map((x, j) => (j === i ? v : x)))
          }
          error={error}
          hint={hint}
        />
      ))}
      <button type="submit">Invia</button>
    </form>
  )
}

const input = (label = 'Password') =>
  screen.getByLabelText(label, { selector: 'input' }) as HTMLInputElement

describe('PasswordField', () => {
  it('starts hidden, with a "show" button linked to the input', () => {
    render(<Form />)
    expect(input().type).toBe('password')
    const button = screen.getByRole('button', { name: 'Mostra password' })
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('aria-controls')).toBe(input().id)
  })

  it('shows and hides the password on click', async () => {
    const user = userEvent.setup()
    render(<Form />)
    await user.type(input(), 'segreta')

    await user.click(screen.getByRole('button', { name: 'Mostra password' }))
    expect(input().type).toBe('text')
    expect(input().value).toBe('segreta')

    await user.click(screen.getByRole('button', { name: 'Nascondi password' }))
    expect(input().type).toBe('password')
    expect(input().value).toBe('segreta')
  })

  it('works from the keyboard: Tab, then Enter or Space', async () => {
    const user = userEvent.setup()
    render(<Form />)
    await user.click(input())
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Mostra password' }),
    )

    await user.keyboard('{Enter}')
    expect(input().type).toBe('text')
    await user.keyboard(' ')
    expect(input().type).toBe('password')
  })

  it('does not send the form', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Form onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: 'Mostra password' }))
    await user.click(input())
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('hides the password again before the form is sent', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Form onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: 'Mostra password' }))
    expect(input().type).toBe('text')

    await user.click(screen.getByRole('button', { name: 'Invia' }))
    // Already hidden when the app's own submit handler runs
    expect(onSubmit).toHaveBeenCalledWith(['password'])
    expect(input().type).toBe('password')
    expect(screen.getByRole('button', { name: 'Mostra password' })).toBeTruthy()
  })

  it('keeps autocomplete, name and id while switching', async () => {
    const user = userEvent.setup()
    render(<Form />)
    const before = {
      id: input().id,
      name: input().name,
      auto: input().autocomplete,
    }
    expect(before.auto).toBe('current-password')
    await user.click(screen.getByRole('button', { name: 'Mostra password' }))
    expect({
      id: input().id,
      name: input().name,
      auto: input().autocomplete,
    }).toEqual(before)
  })

  it('keeps the label, hint and error linked to the input', () => {
    render(<Form error="Password obbligatoria" hint="Almeno 6 caratteri" />)
    expect(input().getAttribute('aria-invalid')).toBe('true')
    const describedBy = input().getAttribute('aria-describedby')!.split(' ')
    const texts = describedBy.map(
      (id) => document.getElementById(id)?.textContent,
    )
    expect(texts).toEqual(['Almeno 6 caratteri', 'Password obbligatoria'])
  })

  it('hides the icon from screen readers', () => {
    render(<Form />)
    const svg = screen
      .getByRole('button', { name: 'Mostra password' })
      .querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('focusable')).toBe('false')
  })

  it('gives each field its own state', async () => {
    const user = userEvent.setup()
    render(<Form labels={['Nuova password', 'Ripeti la password']} />)
    const [first] = screen.getAllByRole('button', { name: 'Mostra password' })
    await user.click(first!)
    expect(input('Nuova password').type).toBe('text')
    expect(input('Ripeti la password').type).toBe('password')
    expect(input('Nuova password').id).not.toBe(input('Ripeti la password').id)
  })
})

describe('TextField without a trailing element', () => {
  it('renders a plain input, as before', () => {
    render(<TextField label="Email" value="" onChange={() => {}} />)
    const field = screen.getByLabelText('Email') as HTMLInputElement
    expect(field.className).toContain('border')
    expect(field.parentElement?.tagName).toBe('DIV')
    expect(field.parentElement?.querySelector('label')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
