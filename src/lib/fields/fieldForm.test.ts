import { describe, expect, it } from 'vitest'
import {
  choicesOf,
  editFieldForm,
  newFieldForm,
  parseFieldForm,
  specFromForm,
} from './fieldForm.ts'

describe('choicesOf', () => {
  it('one per line, trimmed, without empty lines or repeats', () => {
    expect(choicesOf(' Rosso \n\nBlu\nrosso\n Verde')).toEqual([
      'Rosso',
      'Blu',
      'Verde',
    ])
  })
})

describe('parseFieldForm', () => {
  it('a text field', () => {
    const result = parseFieldForm(
      { ...newFieldForm(), label: '  Ditta ', required: true },
      [],
    )
    expect(result).toEqual({
      ok: true,
      label: 'Ditta',
      options: {},
      required: true,
    })
  })

  it('a number keeps its unit; other types drop it', () => {
    const number = parseFieldForm(
      { ...newFieldForm(), label: 'Costo', type: 'number', unit: ' € ' },
      [],
    )
    expect(number.ok && number.options).toEqual({ unit: '€' })
    const text = parseFieldForm(
      { ...newFieldForm(), label: 'Costo', unit: '€' },
      [],
    )
    expect(text.ok && text.options).toEqual({})
  })

  it('a choice field needs at least one choice', () => {
    const empty = parseFieldForm(
      { ...newFieldForm(), label: 'Colore', type: 'single_choice' },
      [],
    )
    expect(empty).toEqual({
      ok: false,
      errors: { choices: 'Scrivi almeno una scelta' },
    })
    const ok = parseFieldForm(
      {
        ...newFieldForm(),
        label: 'Colore',
        type: 'multi_choice',
        choices: 'Rosso\nBlu',
      },
      [],
    )
    expect(ok.ok && ok.options).toEqual({ choices: ['Rosso', 'Blu'] })
  })

  it('refuses an empty name and a name already used (any case)', () => {
    expect(parseFieldForm(newFieldForm(), [])).toMatchObject({
      ok: false,
      errors: { label: 'Inserisci il nome del campo' },
    })
    expect(
      parseFieldForm({ ...newFieldForm(), label: 'ditta' }, ['Ditta']),
    ).toMatchObject({
      ok: false,
      errors: { label: 'C’è già un campo con questo nome' },
    })
  })
})

describe('specFromForm and editing', () => {
  it('makes a key not used yet', () => {
    const result = parseFieldForm({ ...newFieldForm(), label: 'Ditta' }, [])
    if (!result.ok) throw new Error('expected ok')
    expect(specFromForm(result, 'text', ['ditta'])).toEqual({
      key: 'ditta_2',
      label: 'Ditta',
      type: 'text',
      options: {},
      required: false,
    })
  })

  it('the form of an existing field', () => {
    const field = {
      key: 'colore',
      label: 'Colore',
      type: 'single_choice' as const,
      options: { choices: ['Rosso', 'Blu'] },
      required: false,
    }
    expect(editFieldForm(field)).toEqual({
      label: 'Colore',
      type: 'single_choice',
      choices: 'Rosso\nBlu',
      unit: '',
      required: false,
    })
  })
})
