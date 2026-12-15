import { describe, expect, it } from 'vitest'
import type { Timing } from '@/lib/recurrence/expand.ts'
import { groupProjects, projectDays } from './projects.ts'

const days = (start: string, end: string): Timing => ({
  allDay: true,
  startDate: start,
  endDate: end,
})

const project = (title: string, timing: Timing) => ({ title, timing })

describe('projectDays', () => {
  it('timed: the local days in Europe/Rome', () => {
    // 23:30 UTC on 31 March is already 1 April in Rome (summer time)
    expect(
      projectDays({
        allDay: false,
        startAt: '2027-03-31T22:30:00.000Z',
        endAt: '2027-04-02T08:00:00.000Z',
        timezone: 'Europe/Rome',
      }),
    ).toEqual({ start: '2027-04-01', end: '2027-04-02' })
  })
})

describe('groupProjects', () => {
  const today = '2027-03-10'
  const moving = project('Trasloco', days('2027-03-01', '2027-03-15'))
  const party = project('Festa', days('2027-03-10', '2027-03-10'))
  const holiday = project('Vacanza', days('2027-07-01', '2027-07-07'))
  const garden = project('Giardino', days('2027-04-01', '2027-04-01'))
  const old = project('Cantina', days('2027-01-01', '2027-01-02'))
  const older = project('Soffitta', days('2026-11-01', '2026-11-02'))

  it('in progress (first to end first), upcoming (soonest first), past (latest first)', () => {
    expect(
      groupProjects([holiday, older, moving, garden, old, party], today),
    ).toEqual({
      current: [party, moving],
      upcoming: [garden, holiday],
      past: [old, older],
    })
  })

  it('a project ending today is still in progress', () => {
    const ending = project('Pittura', days('2027-03-05', today))
    expect(groupProjects([ending], today).current).toEqual([ending])
  })
})
