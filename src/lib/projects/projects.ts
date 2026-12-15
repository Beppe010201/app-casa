// Projects (events with sections) grouped for the Progetti page: in progress,
// upcoming and past, by their days in Europe/Rome.

import type { Timing } from '@/lib/recurrence/expand.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { instantToZoned } from '@/lib/recurrence/zoned.ts'

/** First and last local day of a project. */
export function projectDays(timing: Timing): {
  start: LocalDate
  end: LocalDate
} {
  if (timing.allDay) return { start: timing.startDate, end: timing.endDate }
  return {
    start: instantToZoned(timing.startAt, timing.timezone).date,
    end: instantToZoned(timing.endAt, timing.timezone).date,
  }
}

export interface ProjectGroups<P> {
  /** Started and not ended: earliest end first. */
  current: P[]
  /** Not started yet: soonest first. */
  upcoming: P[]
  /** Ended: most recent first. */
  past: P[]
}

export function groupProjects<P extends { title: string; timing: Timing }>(
  projects: readonly P[],
  today: LocalDate,
): ProjectGroups<P> {
  const withDays = projects.map((project) => ({
    project,
    ...projectDays(project.timing),
  }))
  const byTitle = (a: { project: P }, b: { project: P }) =>
    a.project.title.localeCompare(b.project.title, 'it')
  const current = withDays
    .filter((p) => p.start <= today && p.end >= today)
    .sort((a, b) => a.end.localeCompare(b.end) || byTitle(a, b))
  const upcoming = withDays
    .filter((p) => p.start > today)
    .sort((a, b) => a.start.localeCompare(b.start) || byTitle(a, b))
  const past = withDays
    .filter((p) => p.end < today)
    .sort((a, b) => b.end.localeCompare(a.end) || byTitle(a, b))
  return {
    current: current.map((p) => p.project),
    upcoming: upcoming.map((p) => p.project),
    past: past.map((p) => p.project),
  }
}
