import { describe, expect, it } from 'vitest'
import { calendarDeleteCounts, calendarDeleteText } from './calendarDelete.ts'

const events = [
  { calendarId: 'c1', isProject: false },
  { calendarId: 'c1', isProject: false },
  { calendarId: 'c1', isProject: true },
  { calendarId: 'c2', isProject: true },
  { calendarId: null, isProject: true },
]

describe('deleting a calendar', () => {
  it('shared: the ordinary events go, the projects stay without a calendar', () => {
    const counts = calendarDeleteCounts(
      { id: 'c1', visibility: 'shared' },
      events,
    )
    expect(counts).toEqual({ removed: 2, removedProjects: 0, kept: 1 })
    expect(calendarDeleteText(counts)).toBe(
      'Verranno eliminati anche i suoi 2 eventi. Il suo progetto resta, senza calendario, con sezioni e voci.',
    )
  })

  it('private: the projects go too', () => {
    const counts = calendarDeleteCounts(
      { id: 'c1', visibility: 'private' },
      events,
    )
    expect(counts).toEqual({ removed: 3, removedProjects: 1, kept: 0 })
    expect(calendarDeleteText(counts)).toBe(
      'Verranno eliminati anche i suoi 3 eventi. È un calendario personale: anche il progetto viene eliminato, con sezioni e voci.',
    )
  })

  it('only projects, several, or nothing at all', () => {
    expect(
      calendarDeleteText({ removed: 0, removedProjects: 0, kept: 2 }),
    ).toBe(
      'Nessun evento verrà eliminato. I suoi 2 progetti restano, senza calendario, con sezioni e voci.',
    )
    expect(
      calendarDeleteText({ removed: 1, removedProjects: 0, kept: 0 }),
    ).toBe('Verrà eliminato anche il suo evento.')
    expect(
      calendarDeleteText({ removed: 2, removedProjects: 2, kept: 0 }),
    ).toBe(
      'Verranno eliminati anche i suoi 2 eventi. È un calendario personale: anche i 2 progetti vengono eliminati, con sezioni e voci.',
    )
    expect(
      calendarDeleteCounts({ id: 'c3', visibility: 'shared' }, events),
    ).toEqual({ removed: 0, removedProjects: 0, kept: 0 })
    expect(
      calendarDeleteText({ removed: 0, removedProjects: 0, kept: 0 }),
    ).toBe('Non contiene eventi.')
  })
})
