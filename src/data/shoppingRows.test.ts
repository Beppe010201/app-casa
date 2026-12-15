import { describe, expect, it } from 'vitest'
import {
  itemRowSchema,
  listRowSchema,
  normalizeTimestamp,
  templateRowSchema,
} from './shoppingRows.ts'

const ID = '11111111-1111-4111-8111-111111111111'
const LIST = '22222222-2222-4222-8222-222222222222'

describe('normalizeTimestamp', () => {
  it.each([
    ['2026-12-08T19:46:54.123456+00:00', '2026-12-08T19:46:54.123Z'],
    ['2026-12-08 19:46:54.123456+00', '2026-12-08T19:46:54.123Z'],
    ['2026-12-08T20:46:54+01:00', '2026-12-08T19:46:54.000Z'],
    ['2026-12-08T19:46:54.1Z', '2026-12-08T19:46:54.100Z'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeTimestamp(input)).toBe(expected)
  })

  it('refuses text that is not a date', () => {
    expect(normalizeTimestamp('ieri')).toBeNull()
  })
})

const itemRow = {
  id: ID,
  list_id: LIST,
  name: 'Latte',
  quantity: 2,
  unit: 'l',
  category_id: null,
  product_id: null,
  note: null,
  checked: false,
  checked_by: null,
  checked_at: null,
  position: 0,
  created_at: '2026-12-08T10:00:00+00:00',
  updated_at: '2026-12-08 10:00:00.5+00',
  household_id: LIST,
  custom_fields: {},
}

describe('itemRowSchema', () => {
  it('converts a row into the app type, with UTC ISO timestamps', () => {
    expect(itemRowSchema.parse(itemRow)).toEqual({
      id: ID,
      listId: LIST,
      name: 'Latte',
      quantity: 2,
      unit: 'l',
      categoryId: null,
      productId: null,
      note: null,
      checked: false,
      checkedBy: null,
      checkedAt: null,
      position: 0,
      customFields: {},
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.500Z',
    })
  })

  it('accepts a quantity sent as text', () => {
    expect(
      itemRowSchema.parse({ ...itemRow, quantity: '1.500' }).quantity,
    ).toBe(1.5)
  })

  it('refuses unexpected data', () => {
    expect(
      itemRowSchema.safeParse({ ...itemRow, quantity: 'tanto' }).success,
    ).toBe(false)
    expect(itemRowSchema.safeParse({ ...itemRow, id: 'x' }).success).toBe(false)
    expect(
      itemRowSchema.safeParse({ ...itemRow, updated_at: 'ieri' }).success,
    ).toBe(false)
  })
})

describe('listRowSchema', () => {
  it('refuses an unknown kind', () => {
    const row = {
      id: ID,
      name: 'Spesa',
      kind: 'wishlist',
      template_id: null,
      archived: false,
      position: 0,
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    }
    expect(listRowSchema.safeParse(row).success).toBe(false)
    expect(listRowSchema.safeParse({ ...row, kind: 'shopping' }).success).toBe(
      true,
    )
  })
})

describe('templateRowSchema', () => {
  const base = {
    id: ID,
    name: 'Settimana',
    description: null,
    schema_version: 1,
    updated_at: '2026-12-08T10:00:00Z',
  }

  it('reads valid content of version 1 (without fields) and 2', () => {
    const payload = { items: [] }
    expect(templateRowSchema.parse({ ...base, payload }).content).toEqual({
      items: [],
      fields: [],
    })
    const v2 = { items: [], fields: [] }
    expect(
      templateRowSchema.parse({ ...base, payload: v2, schema_version: 2 })
        .content,
    ).toEqual(v2)
  })

  it('a damaged or newer template is kept, with unreadable content', () => {
    expect(
      templateRowSchema.parse({ ...base, payload: { items: 'x' } }).content,
    ).toBeNull()
    expect(
      templateRowSchema.parse({
        ...base,
        payload: { items: [], fields: [] },
        schema_version: 3,
      }).content,
    ).toBeNull()
  })
})
