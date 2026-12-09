import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import {
  categoryFormSchema,
  itemFormSchema,
  itemNameSchema,
  listNameSchema,
  productFormSchema,
  templateFormSchema,
} from './shoppingForms.ts'

describe('templateFormSchema', () => {
  const schema = templateFormSchema(['Spesa settimanale'])

  it('reads name and description; empty description → null', () => {
    expect(schema.parse({ name: '  Grigliata ', description: '  ' })).toEqual({
      name: 'Grigliata',
      description: null,
    })
    expect(schema.parse({ name: 'Grigliata', description: ' Per 6 ' })).toEqual(
      { name: 'Grigliata', description: 'Per 6' },
    )
  })

  it('refuses an empty, too long or already used name', () => {
    const message = (name: string) =>
      schema.safeParse({ name, description: '' }).error?.issues[0]?.message
    expect(message(' ')).toBe('Inserisci il nome del modello')
    expect(message('x'.repeat(61))).toMatch(/al massimo 60/)
    expect(message('spesa  SETTIMANALE')).toBe(
      'Esiste già un modello con questo nome',
    )
  })

  it('refuses a description over 200 characters', () => {
    expect(
      schema.safeParse({ name: 'X', description: 'x'.repeat(201) }).success,
    ).toBe(false)
  })
})

const CAT = '66666666-6666-4666-8666-666666666666'

const form = (over: Record<string, string> = {}) => ({
  name: 'Latte',
  quantity: '',
  unit: '',
  categoryId: '',
  note: '',
  ...over,
})

describe('listNameSchema and itemNameSchema', () => {
  it('trim and require a name within the database limits', () => {
    expect(listNameSchema.parse('  Spesa  ')).toBe('Spesa')
    expect(listNameSchema.safeParse('   ').success).toBe(false)
    expect(listNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
    expect(itemNameSchema.parse(' Pane ')).toBe('Pane')
    expect(itemNameSchema.safeParse('x'.repeat(101)).success).toBe(false)
  })
})

describe('itemFormSchema', () => {
  it('empty fields become null', () => {
    expect(itemFormSchema.parse(form())).toEqual({
      name: 'Latte',
      quantity: null,
      unit: null,
      categoryId: null,
      note: null,
    })
  })

  it('reads quantity with comma, trims unit and note, keeps the category', () => {
    expect(
      itemFormSchema.parse(
        form({ quantity: '1,5', unit: ' kg ', categoryId: CAT, note: ' bio ' }),
      ),
    ).toEqual({
      name: 'Latte',
      quantity: 1.5,
      unit: 'kg',
      categoryId: CAT,
      note: 'bio',
    })
  })

  it('one message per wrong field, in Italian', () => {
    const result = itemFormSchema.safeParse(
      form({
        name: ' ',
        quantity: '0',
        unit: 'x'.repeat(16),
        note: 'x'.repeat(501),
      }),
    )
    expect(result.success).toBe(false)
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Scrivi cosa aggiungere',
      quantity: 'La quantità deve essere maggiore di zero',
      unit: "L'unità può avere al massimo 15 caratteri",
      note: 'La nota può avere al massimo 500 caratteri',
    })
  })

  it('refuses a malformed category', () => {
    expect(itemFormSchema.safeParse(form({ categoryId: 'pane' })).success).toBe(
      false,
    )
  })
})

describe('categoryFormSchema', () => {
  const schema = categoryFormSchema(['Pane', ' Frutta e verdura '])
  const ok = { name: ' Surgelati ', icon: '🧊', color: '#4f46e5' }

  it('accepts a name, one emoji and a palette color', () => {
    expect(schema.parse(ok)).toEqual({
      name: 'Surgelati',
      icon: '🧊',
      color: '#4f46e5',
    })
  })

  it('refuses a name already used by another category, in any case', () => {
    const result = schema.safeParse({ ...ok, name: 'PANE' })
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Esiste già una categoria con questo nome',
    })
    expect(schema.safeParse({ ...ok, name: 'frutta e verdura' }).success).toBe(
      false,
    )
  })

  it('one message per wrong field', () => {
    const result = schema.safeParse({ name: '', icon: 'ab', color: '#123456' })
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Inserisci il nome della categoria',
      icon: "Scegli un'emoji",
      color: 'Scegli un colore',
    })
    expect(schema.safeParse({ ...ok, name: 'x'.repeat(41) }).success).toBe(
      false,
    )
    expect(schema.safeParse({ ...ok, icon: '🧊🧊' }).success).toBe(false)
  })
})

describe('productFormSchema', () => {
  const schema = productFormSchema(['Latte intero', 'Pane'])
  const ok = { name: 'Latte', quantity: '2', unit: 'l', categoryId: '' }

  it('reads name, usual quantity, unit and category', () => {
    expect(schema.parse(ok)).toEqual({
      name: 'Latte',
      quantity: 2,
      unit: 'l',
      categoryId: null,
    })
  })

  it('refuses the name of another product, in any case and spacing', () => {
    const result = schema.safeParse({ ...ok, name: ' latte   INTERO ' })
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Esiste già un prodotto con questo nome',
    })
  })

  it('the same rules as an item for the other fields', () => {
    const result = schema.safeParse({ ...ok, name: '', quantity: '-1' })
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Inserisci il nome del prodotto',
      quantity: 'La quantità deve essere maggiore di zero',
    })
  })
})
