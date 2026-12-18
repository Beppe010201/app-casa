import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import { expenseCategoryFormSchema, expenseFormSchema } from './expenseForms.ts'

const CAT = '44444444-4444-4444-8444-444444444444'
const ME = '11111111-1111-4111-8111-111111111111'

const form = {
  spentOn: '2027-03-31',
  amount: '12,50',
  categoryId: CAT,
  paidBy: ME,
  note: '  Spesa grande ',
}

describe('expenseFormSchema', () => {
  it('reads a complete expense', () => {
    expect(expenseFormSchema.parse(form)).toEqual({
      spentOn: '2027-03-31',
      amount: 1250,
      categoryId: CAT,
      paidBy: ME,
      note: 'Spesa grande',
    })
  })

  it('category, who paid and note are optional', () => {
    expect(
      expenseFormSchema.parse({
        ...form,
        categoryId: '',
        paidBy: '',
        note: ' ',
      }),
    ).toMatchObject({ categoryId: null, paidBy: null, note: null })
  })

  it('says what is wrong, in Italian', () => {
    const result = expenseFormSchema.safeParse({
      ...form,
      spentOn: '',
      amount: '0',
      note: 'x'.repeat(501),
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({
        spentOn: 'Scegli il giorno della spesa',
        amount: "L'importo deve essere più di zero",
        note: 'La nota può avere al massimo 500 caratteri',
      })
    }
    expect(
      expenseFormSchema.safeParse({ ...form, spentOn: '1999-12-31' }).success,
    ).toBe(false)
    expect(expenseFormSchema.safeParse({ ...form, amount: '' }).success).toBe(
      false,
    )
  })
})

describe('expenseCategoryFormSchema', () => {
  const category = { name: 'Casa', icon: '🏠', color: '#0d9488', budget: '' }

  it('budget empty = none; otherwise in cents', () => {
    const schema = expenseCategoryFormSchema([])
    expect(schema.parse(category).budget).toBeNull()
    expect(schema.parse({ ...category, budget: '450' }).budget).toBe(45000)
  })

  it('refuses a name already used, a wrong budget and a missing emoji', () => {
    const result = expenseCategoryFormSchema(['casa']).safeParse({
      ...category,
      icon: '',
      budget: '-3',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({
        name: 'Esiste già una categoria con questo nome',
        icon: "Scegli un'emoji",
        budget: "L'importo deve essere più di zero",
      })
    }
  })
})
