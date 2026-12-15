// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Calendar, CalendarEvent, OccurrenceStatus } from '@/data/types.ts'
import { CalendarViews } from './CalendarViews.tsx'
import type { CalendarRows } from './occurrences.ts'
import { rememberPick } from './quickPick.ts'

const nav = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => nav)

const T = '2026-12-10T10:00:00.000Z'

const calendar = (
  id: string,
  name: string,
  position: number,
  trackDone = false,
): Calendar => ({
  id,
  name,
  icon: '📅',
  color: '#0d9488',
  position,
  visibility: 'shared',
  kind: 'standard',
  ownerId: null,
  trackDone,
  templateId: null,
  updatedAt: T,
})

// Every Monday 09:00-10:00 from 4 Jan 2027, in "Faccende" (to tick)
const chores: CalendarEvent = {
  id: 'chores',
  calendarId: 'f',
  title: 'Pulizie',
  color: null,
  description: null,
  timing: {
    allDay: false,
    startAt: '2027-01-04T08:00:00.000Z',
    endAt: '2027-01-04T09:00:00.000Z',
    timezone: 'Europe/Rome',
  },
  rrule: 'FREQ=WEEKLY;BYDAY=MO',
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
  createdAt: T,
  updatedAt: T,
}

const party: CalendarEvent = {
  id: 'party',
  calendarId: 'c',
  title: 'Festa',
  color: null,
  description: null,
  timing: { allDay: true, startDate: '2027-01-06', endDate: '2027-01-06' },
  rrule: null,
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
  createdAt: T,
  updatedAt: T,
}

const done: OccurrenceStatus = {
  id: 's',
  eventId: 'chores',
  occurrenceKey: '2027-01-04',
  done: true,
  doneBy: 'u1',
  doneAt: T,
  updatedAt: T,
}

const rows: CalendarRows = {
  calendars: [calendar('c', 'Casa', 0), calendar('f', 'Faccende', 1, true)],
  events: [chores, party],
  exceptions: [],
  statuses: [done],
}

beforeEach(() => {
  vi.resetAllMocks()
  rememberPick(null)
})
afterEach(cleanup)

describe('CalendarViews', () => {
  it('week: every day, with "Niente" on empty days and the done box', async () => {
    const onToggleDone = vi.fn()
    render(
      <CalendarViews
        view="week"
        date="2027-01-06"
        rows={rows}
        hidden={[]}
        setHidden={vi.fn()}
        onToggleDone={onToggleDone}
      />,
    )
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      '4–10 gen 2027',
    )
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7)
    expect(screen.getAllByText('Niente')).toHaveLength(5)
    const box = screen.getByRole('checkbox', {
      name: 'Fatto: Pulizie, 09:00–10:00',
    }) as HTMLInputElement
    expect(box.checked).toBe(true)
    await userEvent.click(box)
    expect(onToggleDone).toHaveBeenCalledWith(
      expect.objectContaining({ key: '2027-01-04' }),
      false,
    )
    // A calendar without "Eventi da spuntare" has no box
    expect(screen.queryByRole('checkbox', { name: /Festa/ })).toBeNull()
  })

  it('agenda: only days with events; links open the occurrence', () => {
    render(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={rows}
        hidden={[]}
        setHidden={vi.fn()}
      />,
    )
    expect(screen.queryByText('Niente')).toBeNull()
    const links = screen.getAllByRole('link', { name: /Pulizie/ })
    // 5 Mondays in 30 days from 4 Jan
    expect(links).toHaveLength(5)
    expect(links[1]!.getAttribute('href')).toBe(
      '#/calendari/evento/chores/2027-01-11',
    )
  })

  it('month: a button per day says how many events; choosing changes the day', async () => {
    render(
      <CalendarViews
        view="month"
        date="2027-01-15"
        rows={rows}
        hidden={[]}
        setHidden={vi.fn()}
      />,
    )
    const sixth = screen.getByRole('button', { name: /^mercoledì 6 gennaio/ })
    expect(sixth.getAttribute('aria-label')).toMatch(/: 1 evento$/)
    expect(
      screen
        .getByRole('button', { name: /^venerdì 15 gennaio/ })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    await userEvent.click(sixth)
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'calendar', view: 'month', date: '2027-01-06' },
      { replace: true },
    )
  })

  it('‹ › move by the view and replace the address', async () => {
    render(
      <CalendarViews
        view="week"
        date="2027-01-06"
        rows={rows}
        hidden={[]}
        setHidden={vi.fn()}
      />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Settimana successiva' }),
    )
    expect(nav.navigate).toHaveBeenLastCalledWith(
      { name: 'calendar', view: 'week', date: '2027-01-13' },
      { replace: true },
    )
    await userEvent.click(screen.getByRole('button', { name: 'Oggi' }))
    expect(nav.navigate).toHaveBeenLastCalledWith(
      { name: 'calendar', view: 'week', date: null },
      { replace: true },
    )
  })

  it('the filter hides a calendar and saves the choice', async () => {
    const setHidden = vi.fn().mockResolvedValue(undefined)
    const { rerender } = render(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={rows}
        hidden={[]}
        setHidden={setHidden}
      />,
    )
    expect(screen.getByText('Calendari: tutti visibili')).toBeTruthy()
    const filter = screen.getByRole('group', { name: 'Calendari da mostrare' })
    await userEvent.click(
      within(filter).getByRole('checkbox', { name: /Casa/ }),
    )
    expect(setHidden).toHaveBeenCalledWith(['c'])

    rerender(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={rows}
        hidden={['c']}
        setHidden={setHidden}
      />,
    )
    expect(screen.getByText('Calendari: 1 nascosto')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Festa/ })).toBeNull()
  })

  it('quick pick: one tap shows one calendar only; "Tutti" shows them again', async () => {
    const setHidden = vi.fn()
    const view = (
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={rows}
        hidden={[]}
        setHidden={setHidden}
      />
    )
    const { unmount } = render(view)
    const bar = screen.getByRole('group', { name: 'Calendari da vedere' })
    const all = within(bar).getByRole('button', { name: 'Tutti' })
    expect(all.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('link', { name: /Festa/ })).toHaveLength(1)

    const chores = within(bar).getByRole('button', { name: /Faccende/ })
    await userEvent.click(chores)
    expect(chores.getAttribute('aria-pressed')).toBe('true')
    expect(all.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByRole('link', { name: /Festa/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: /Pulizie/ })).toHaveLength(5)
    // The filter saved in the account does not change
    expect(setHidden).not.toHaveBeenCalled()
    expect(screen.getByText('Calendari: tutti visibili')).toBeTruthy()

    // Kept while the app is open (e.g. after opening an event)
    unmount()
    render(view)
    expect(screen.queryByRole('link', { name: /Festa/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Tutti' }))
    expect(screen.getAllByRole('link', { name: /Festa/ })).toHaveLength(1)
  })

  it('quick pick: only calendars shown by the filter; a hidden pick means "Tutti"', async () => {
    const three: CalendarRows = {
      ...rows,
      calendars: [...rows.calendars, calendar('w', 'Lavoro', 2)],
    }
    const { rerender } = render(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={three}
        hidden={['w']}
        setHidden={vi.fn()}
      />,
    )
    const bar = screen.getByRole('group', { name: 'Calendari da vedere' })
    expect(
      within(bar)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Tutti', '📅Casa', '📅Faccende'])
    await userEvent.click(within(bar).getByRole('button', { name: /Casa/ }))
    expect(screen.queryByRole('link', { name: /Pulizie/ })).toBeNull()

    // Casa hidden by the filter: back to all the visible ones
    rerender(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={three}
        hidden={['c']}
        setHidden={vi.fn()}
      />,
    )
    expect(
      screen
        .getByRole('button', { name: 'Tutti' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(screen.getAllByRole('link', { name: /Pulizie/ })).toHaveLength(5)
  })

  it('quick pick: not shown with only one visible calendar', () => {
    render(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={rows}
        hidden={['c']}
        setHidden={vi.fn()}
      />,
    )
    expect(
      screen.queryByRole('group', { name: 'Calendari da vedere' }),
    ).toBeNull()
  })

  it('a moved occurrence shows on its new day like any other', () => {
    render(
      <CalendarViews
        view="week"
        date="2027-01-13"
        rows={{
          ...rows,
          exceptions: [
            {
              id: 'x',
              eventId: 'chores',
              occurrenceKey: '2027-01-11',
              action: 'moved',
              timing: {
                allDay: false,
                startAt: '2027-01-12T17:00:00.000Z',
                endAt: '2027-01-12T18:00:00.000Z',
                timezone: 'Europe/Rome',
              },
              updatedAt: T,
            },
          ],
        }}
        hidden={[]}
        setHidden={vi.fn()}
      />,
    )
    const monday = screen.getByRole('region', { name: /lunedì 11 gennaio/ })
    expect(within(monday).getByText('Niente')).toBeTruthy()
    const tuesday = screen.getByRole('region', { name: /martedì 12 gennaio/ })
    const link = within(tuesday).getByRole('link', { name: /Pulizie/ })
    expect(link.getAttribute('href')).toBe(
      '#/calendari/evento/chores/2027-01-11',
    )
    expect(within(link).getByText('18:00–19:00')).toBeTruthy()
    expect(screen.queryByText(/spostat/)).toBeNull()
  })

  it('an event with its own color shows it instead of the calendar color', () => {
    render(
      <CalendarViews
        view="agenda"
        date="2027-01-04"
        rows={{ ...rows, events: [chores, { ...party, color: '#dc2626' }] }}
        hidden={[]}
        setHidden={vi.fn()}
      />,
    )
    const dotOf = (name: RegExp) =>
      screen.getAllByRole('link', { name })[0]!.querySelector('span')!
    expect(dotOf(/Festa/).className).toContain('bg-[#dc2626]')
    expect(dotOf(/Pulizie/).className).toContain('bg-[#0d9488]')
  })
})
