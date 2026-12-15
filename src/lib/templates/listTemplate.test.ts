import { describe, expect, it } from 'vitest'
import {
  LIST_TEMPLATE_MAX_ITEMS,
  itemsFromTemplate,
  readListTemplate,
  templateFromItems,
} from './listTemplate.ts'

const FRUTTA = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Frutta e verdura',
}
const PANE = { id: '22222222-2222-4222-8222-222222222222', name: 'Pane' }

const item = (name: string, over: Record<string, unknown> = {}) => ({
  name,
  quantity: null,
  unit: null,
  categoryId: null,
  note: null,
  ...over,
})

describe('templateFromItems', () => {
  it('saves every item once, with category id and name, without the checked state', () => {
    const payload = templateFromItems(
      [
        item('Mele', { quantity: 1.5, unit: 'kg', categoryId: FRUTTA.id }),
        item('Pane', { categoryId: PANE.id, note: 'integrale' }),
        item('mele '),
        item('Sale'),
      ],
      [FRUTTA, PANE],
    )
    expect(payload.items).toEqual([
      {
        name: 'Mele',
        quantity: 1.5,
        unit: 'kg',
        categoryId: FRUTTA.id,
        categoryName: 'Frutta e verdura',
        note: null,
        customFields: {},
      },
      {
        name: 'Pane',
        quantity: null,
        unit: null,
        categoryId: PANE.id,
        categoryName: 'Pane',
        note: 'integrale',
        customFields: {},
      },
      {
        name: 'Sale',
        quantity: null,
        unit: null,
        categoryId: null,
        categoryName: null,
        note: null,
        customFields: {},
      },
    ])
  })

  it('drops a category that no longer exists', () => {
    const payload = templateFromItems(
      [item('Orfana', { categoryId: '33333333-3333-4333-8333-333333333333' })],
      [FRUTTA],
    )
    expect(payload.items[0]).toMatchObject({
      categoryId: null,
      categoryName: null,
    })
  })

  it('keeps at most the maximum number of items', () => {
    const many = Array.from({ length: LIST_TEMPLATE_MAX_ITEMS + 5 }, (_, i) =>
      item(`Voce ${i}`),
    )
    expect(templateFromItems(many, []).items).toHaveLength(
      LIST_TEMPLATE_MAX_ITEMS,
    )
  })
})

describe('readListTemplate', () => {
  it('reads back what was saved', () => {
    const payload = templateFromItems(
      [item('Latte', { quantity: 2, unit: 'l' })],
      [],
    )
    expect(readListTemplate(1, JSON.parse(JSON.stringify(payload)))).toEqual({
      ok: true,
      payload,
    })
  })

  it('refuses unknown versions and malformed content', () => {
    expect(readListTemplate(3, { items: [] })).toEqual({
      ok: false,
      error: 'unsupported_version',
    })
    expect(readListTemplate(1, { items: [{ name: '' }] })).toEqual({
      ok: false,
      error: 'invalid_content',
    })
    expect(
      readListTemplate(1, { items: [item('X', { quantity: -1 })] }),
    ).toEqual({
      ok: false,
      error: 'invalid_content',
    })
    expect(readListTemplate(1, null)).toEqual({
      ok: false,
      error: 'invalid_content',
    })
    expect(readListTemplate(1, { items: 'tante' })).toEqual({
      ok: false,
      error: 'invalid_content',
    })
  })
})

describe('version 2: fields of the list', () => {
  const fields = [
    {
      key: 'marca',
      label: 'Marca',
      type: 'text' as const,
      options: {},
      required: false,
    },
    {
      key: 'reparto',
      label: 'Reparto',
      type: 'single_choice' as const,
      options: { choices: ['Banco', 'Scaffale'] },
      required: false,
    },
  ]

  it('reads a version 1 template as one without fields and values', () => {
    const v1 = { ...item('Latte'), categoryName: null }
    expect(readListTemplate(1, { items: [v1] })).toEqual({
      ok: true,
      payload: { fields: [], items: [{ ...v1, customFields: {} }] },
    })
  })

  it('keeps the fields and only the values that match them', () => {
    const payload = templateFromItems(
      [
        item('Latte', {
          customFields: { marca: 'Bio', reparto: 'Altro', vecchio: 1 },
        }),
      ],
      [],
      fields,
    )
    expect(payload.fields).toEqual(fields)
    expect(payload.items[0]?.customFields).toEqual({ marca: 'Bio' })
    expect(readListTemplate(2, JSON.parse(JSON.stringify(payload)))).toEqual({
      ok: true,
      payload,
    })
    expect(itemsFromTemplate(payload, [])[0]?.customFields).toEqual({
      marca: 'Bio',
    })
  })

  it('refuses two fields with the same key', () => {
    expect(
      readListTemplate(2, { fields: [fields[0], fields[0]], items: [] }),
    ).toEqual({ ok: false, error: 'invalid_content' })
  })
})

describe('itemsFromTemplate', () => {
  const saved = templateFromItems(
    [
      item('Mele', { categoryId: FRUTTA.id }),
      item('Pane', { categoryId: PANE.id }),
      item('Sale'),
    ],
    [FRUTTA, PANE],
  )

  it('uses the same categories when they still exist', () => {
    expect(
      itemsFromTemplate(saved, [FRUTTA, PANE]).map((i) => i.categoryId),
    ).toEqual([FRUTTA.id, PANE.id, null])
  })

  it('finds a category deleted and created again by its name (any case)', () => {
    const newFrutta = {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'FRUTTA E VERDURA',
    }
    expect(
      itemsFromTemplate(saved, [newFrutta]).map((i) => i.categoryId),
    ).toEqual([newFrutta.id, null, null])
  })
})
