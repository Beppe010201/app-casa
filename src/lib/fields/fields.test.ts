import { describe, expect, it } from 'vitest'
import {
  fieldSpecSchema,
  formatValue,
  inputsFromValues,
  newFieldKey,
  parseFieldInputs,
  readValues,
  safeLink,
  shownValues,
  type FieldSpec,
} from './fields.ts'

const spec = (
  key: string,
  type: FieldSpec['type'],
  over: Partial<FieldSpec> = {},
): FieldSpec => ({
  key,
  label: key,
  type,
  options: {},
  required: false,
  ...over,
})

const COSTO = spec('costo', 'number', {
  label: 'Costo',
  options: { unit: '€' },
})
const DITTA = spec('ditta', 'text', { label: 'Ditta' })
const TIPO = spec('tipo', 'single_choice', {
  options: { choices: ['Caldaia', 'Condizionatore'] },
})
const ZONE = spec('zone', 'multi_choice', {
  options: { choices: ['Cucina', 'Bagno', 'Sala'] },
})
const GARANZIA = spec('garanzia', 'boolean')
const QUANDO = spec('quando', 'date')
const SITO = spec('sito', 'link')
const ALL = [COSTO, DITTA, TIPO, ZONE, GARANZIA, QUANDO, SITO]

describe('newFieldKey', () => {
  it('makes a key from the label, without accents or symbols', () => {
    expect(newFieldKey("Note sull'intervento", [])).toBe('note_sull_intervento')
    expect(newFieldKey('Città  di nascita!', [])).toBe('citta_di_nascita')
    expect(newFieldKey('€€€', [])).toBe('campo')
  })

  it('never repeats a key already used', () => {
    expect(newFieldKey('Costo', ['costo', 'costo_2'])).toBe('costo_3')
  })
})

describe('fieldSpecSchema', () => {
  it('wants choices for choice fields', () => {
    expect(fieldSpecSchema.safeParse(spec('x', 'single_choice')).success).toBe(
      false,
    )
    expect(fieldSpecSchema.safeParse(TIPO).success).toBe(true)
  })

  it('refuses unknown types (photo arrives with Fase 6) and bad keys', () => {
    expect(fieldSpecSchema.safeParse({ ...DITTA, type: 'photo' }).success).toBe(
      false,
    )
    expect(fieldSpecSchema.safeParse({ ...DITTA, key: 'Ditta' }).success).toBe(
      false,
    )
  })
})

describe('readValues', () => {
  it('keeps only values that match their field, dropping unknown keys', () => {
    expect(
      readValues(ALL, {
        costo: 120.5,
        ditta: 'Rossi',
        tipo: 'Forno', // choice removed later
        zone: ['Bagno', 'Garage', 'Cucina'],
        garanzia: 'sì',
        quando: '2027-02-30',
        sito: 'javascript:alert(1)',
        vecchio: 'x',
      }),
    ).toEqual({ costo: 120.5, ditta: 'Rossi', zone: ['Cucina', 'Bagno'] })
  })

  it('reads nothing from something that is not an object', () => {
    expect(readValues(ALL, null)).toEqual({})
    expect(readValues(ALL, [1, 2])).toEqual({})
  })
})

describe('parseFieldInputs', () => {
  it('turns what was typed into values, leaving empty fields out', () => {
    const result = parseFieldInputs(ALL, {
      costo: '1200,50',
      ditta: '  Rossi  ',
      tipo: '',
      zone: ['Sala', 'Cucina'],
      garanzia: true,
      quando: '2027-03-01',
      sito: 'https://example.com/manuale',
    })
    expect(result).toEqual({
      ok: true,
      values: {
        costo: 1200.5,
        ditta: 'Rossi',
        zone: ['Cucina', 'Sala'],
        garanzia: true,
        quando: '2027-03-01',
        sito: 'https://example.com/manuale',
      },
    })
  })

  it('gives one Italian message per wrong field', () => {
    const result = parseFieldInputs(ALL, {
      costo: 'tanto',
      sito: 'javascript:alert(1)',
      quando: '31/02/2027',
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors).sort()).toEqual([
      'costo',
      'quando',
      'sito',
    ])
    expect(result.errors.sito).toMatch(/https:\/\//)
  })

  it('checks required fields; an unchecked required box is "no"', () => {
    const required = [
      spec('ditta', 'text', { required: true }),
      spec('ok', 'boolean', { required: true }),
      spec('zone', 'multi_choice', {
        required: true,
        options: { choices: ['A'] },
      }),
    ]
    const result = parseFieldInputs(required, { ok: false })
    expect(result).toEqual({
      ok: false,
      errors: { ditta: 'Campo obbligatorio', zone: 'Scegli un valore' },
    })
    expect(parseFieldInputs(required, { ditta: 'x', zone: ['A'] })).toEqual({
      ok: true,
      values: { ditta: 'x', ok: false, zone: ['A'] },
    })
  })

  it('accepts negative numbers and refuses too many decimals', () => {
    expect(parseFieldInputs([COSTO], { costo: '-3' })).toEqual({
      ok: true,
      values: { costo: -3 },
    })
    expect(parseFieldInputs([COSTO], { costo: '1,2345' }).ok).toBe(false)
  })

  it('round-trips through the form inputs', () => {
    const values = {
      costo: 99.9,
      zone: ['Bagno'],
      garanzia: true,
      quando: '2027-01-15',
    }
    const inputs = inputsFromValues(ALL, values)
    expect(inputs.costo).toBe('99,9')
    expect(parseFieldInputs(ALL, inputs)).toEqual({ ok: true, values })
  })
})

describe('safeLink', () => {
  it('opens only http and https addresses', () => {
    expect(safeLink('https://example.com')).toBe('https://example.com/')
    expect(safeLink('http://example.com/a b')).toBe('http://example.com/a%20b')
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('data:text/html,<b>x</b>')).toBeNull()
    expect(safeLink('example.com')).toBeNull()
    expect(safeLink('https://')).toBeNull()
  })
})

describe('showing values', () => {
  it('formats numbers, dates, yes/no and choices in Italian', () => {
    expect(formatValue(COSTO, 1234.5)).toBe('1234,50 €')
    expect(formatValue(GARANZIA, false)).toBe('No')
    expect(formatValue(ZONE, ['Cucina', 'Bagno'])).toBe('Cucina, Bagno')
    expect(formatValue(QUANDO, '2027-03-01')).toMatch(/mar/)
  })

  it('shows euro amounts with decimals always with two decimals', () => {
    expect(formatValue(COSTO, 12.5)).toBe('12,50 €')
    expect(formatValue(COSTO, 0.1)).toBe('0,10 €')
    expect(formatValue(COSTO, 12.345)).toBe('12,35 €')
    expect(formatValue(COSTO, 20)).toBe('20 €')
    const peso = spec('peso', 'number', { options: { unit: 'kg' } })
    expect(formatValue(peso, 12.5)).toBe('12,5 kg')
    expect(formatValue(peso, 0.125)).toBe('0,125 kg')
  })

  it('lists the values in the order of the fields, links with their address', () => {
    expect(
      shownValues([DITTA, COSTO, SITO], {
        sito: 'https://example.com',
        costo: 50,
        ditta: 'Rossi',
      }),
    ).toEqual([
      { key: 'ditta', label: 'Ditta', text: 'Rossi', href: null },
      { key: 'costo', label: 'Costo', text: '50 €', href: null },
      {
        key: 'sito',
        label: 'sito',
        text: 'https://example.com',
        href: 'https://example.com/',
      },
    ])
  })
})
