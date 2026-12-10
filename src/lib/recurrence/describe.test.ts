import { describe, expect, it } from 'vitest'
import { describeRRule, joinItalian, monthlyChoices } from './describe.ts'

describe('describeRRule', () => {
  it.each([
    ['FREQ=DAILY', '2027-01-04', 'Ogni giorno'],
    ['FREQ=DAILY;INTERVAL=3', '2027-01-04', 'Ogni 3 giorni'],
    [
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270331',
      '2027-01-04',
      'Ogni 2 settimane, lun e gio, fino al 31 mar 2027',
    ],
    [
      'FREQ=WEEKLY;BYDAY=MO,WE,FR',
      '2027-01-04',
      'Ogni settimana, lun, mer e ven',
    ],
    ['FREQ=MONTHLY;BYMONTHDAY=15', '2027-01-15', 'Ogni mese, il giorno 15'],
    ['FREQ=MONTHLY;BYDAY=2TU', '2027-01-12', 'Ogni mese, il secondo martedì'],
    ['FREQ=MONTHLY;BYDAY=1SU', '2027-01-03', 'Ogni mese, la prima domenica'],
    [
      'FREQ=MONTHLY;BYDAY=-1FR;COUNT=6',
      '2027-01-29',
      "Ogni mese, l'ultimo venerdì, 6 volte",
    ],
    ['FREQ=MONTHLY;BYDAY=-1SU', '2027-01-31', "Ogni mese, l'ultima domenica"],
    ['FREQ=MONTHLY;BYMONTHDAY=-1', '2027-01-31', "Ogni mese, l'ultimo giorno"],
    [
      'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=15',
      '2027-03-15',
      'Ogni anno, il 15 marzo',
    ],
    ['FREQ=DAILY;COUNT=1', '2027-01-04', 'Ogni giorno, 1 volta'],
  ])('%s', (rule, start, expected) => {
    expect(describeRRule(rule, start)).toBe(expected)
  })

  it('an unknown rule still gets a text', () => {
    expect(describeRRule('FREQ=HOURLY', '2027-01-04')).toBe('Si ripete')
  })
})

describe('monthlyChoices', () => {
  it('a day in the middle: same day or nth weekday', () => {
    expect(monthlyChoices('2027-01-12')).toEqual([
      { mode: 'day', label: 'il giorno 12' },
      { mode: 'weekday', label: 'il secondo martedì' },
    ])
  })

  it('the 4th Friday that is also the last', () => {
    expect(monthlyChoices('2027-02-26').map((c) => c.mode)).toEqual([
      'day',
      'weekday',
      'last-weekday',
    ])
  })

  it('the 5th weekday: no "fifth", only "last"; last day of the month', () => {
    expect(monthlyChoices('2027-01-31')).toEqual([
      { mode: 'day', label: 'il giorno 31' },
      { mode: 'last-weekday', label: "l'ultima domenica" },
      { mode: 'last-day', label: "l'ultimo giorno" },
    ])
  })
})

describe('joinItalian', () => {
  it('joins with commas and "e"', () => {
    expect(joinItalian([])).toBe('')
    expect(joinItalian(['a'])).toBe('a')
    expect(joinItalian(['a', 'b', 'c'])).toBe('a, b e c')
  })
})
