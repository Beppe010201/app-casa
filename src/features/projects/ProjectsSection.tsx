import { useState } from 'react'
import { hashOf, type Route } from '@/app/routes.ts'
import { colorBackground } from '@/components/colorClasses.ts'
import { Notice } from '@/components/Notice.tsx'
import type {
  Calendar,
  CalendarEvent,
  Member,
  ProjectSection,
  SectionItem,
} from '@/data/types.ts'
import { isReady } from '@/features/calendar/calendarState.ts'
import {
  CalendarLoading,
  CalendarStatus,
} from '@/features/calendar/CalendarStatus.tsx'
import { EventPage, NewEventPage } from '@/features/calendar/EventPage.tsx'
import { newEventForm } from '@/features/calendar/eventFormState.ts'
import { NO_CALENDAR_COLOR } from '@/features/calendar/occurrences.ts'
import { projectRoutes } from '@/features/calendar/eventRoutes.ts'
import { shortDay } from '@/features/calendar/format.ts'
import { useCalendars } from '@/features/calendar/useCalendars.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { groupProjects, projectDays } from '@/lib/projects/projects.ts'
import { progressOf } from '@/lib/projects/sections.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { todayIn } from '@/lib/recurrence/zoned.ts'

interface ProjectsSectionProps {
  userId: string
  householdId: string
  route: Extract<Route, { name: 'projects' | 'project' | 'newProject' }>
  members: readonly Member[]
}

/** The Progetti section: the list, one project, a new project. */
export function ProjectsSection({
  userId,
  householdId,
  route,
  members,
}: ProjectsSectionProps) {
  const calendars = useCalendars(userId, householdId)
  const { state, apply, setDone, setItemChecked } = calendars
  const [failure, setFailure] = useState<string>()

  const status = (
    <>
      <CalendarStatus
        state={state}
        reload={calendars.reload}
        sync={calendars.sync}
        discarded={calendars.discarded}
        onDismissDiscarded={calendars.dismissDiscarded}
      />
      {failure && <Notice kind="error">{failure}</Notice>}
    </>
  )

  if (!isReady(state)) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        <CalendarLoading state={state} />
      </div>
    )
  }

  const routes = projectRoutes()

  return (
    <div className="flex flex-col gap-4">
      {status}
      {route.name === 'projects' && (
        <ProjectsList
          projects={state.events.filter((event) => event.isProject)}
          calendars={state.calendars}
          sections={state.sections}
          items={state.sectionItems}
        />
      )}
      {route.name === 'newProject' && (
        <NewEventPage
          householdId={householdId}
          date={null}
          calendars={state.calendars}
          // A project usually lasts whole days; no calendar at first ("---")
          initialForm={{
            ...newEventForm(todayIn(), state.calendars),
            calendarId: '',
            allDay: true,
          }}
          fields={state.fields}
          apply={apply}
          project
          routes={routes}
        />
      )}
      {route.name === 'project' && (
        <EventPage
          householdId={householdId}
          eventId={route.eventId}
          occurrenceKey={null}
          rows={state}
          members={members}
          apply={apply}
          onToggleDone={(occurrence, done) => {
            setFailure(undefined)
            setDone(occurrence.event.id, occurrence.key, done).catch(
              (error: unknown) => setFailure(errorMessage(error)),
            )
          }}
          fields={state.fields}
          sections={state.sections}
          sectionItems={state.sectionItems}
          onCheckItem={(item, checked) => {
            setFailure(undefined)
            setItemChecked(item.id, checked).catch((error: unknown) =>
              setFailure(errorMessage(error)),
            )
          }}
          routes={routes}
        />
      )}
    </div>
  )
}

interface ProjectsListProps {
  projects: CalendarEvent[]
  calendars: readonly Calendar[]
  sections: readonly ProjectSection[]
  items: readonly SectionItem[]
}

/** "lun 1 mar – mer 3 mar", with the year when it is not this one. */
function projectSpan(project: CalendarEvent, today: LocalDate): string {
  const { start, end } = projectDays(project.timing)
  const day = (date: LocalDate) =>
    date.slice(0, 4) === today.slice(0, 4)
      ? shortDay(date)
      : `${shortDay(date)} ${date.slice(0, 4)}`
  return start === end ? day(start) : `${day(start)} – ${day(end)}`
}

/** In progress, upcoming, past (closed at first), with "3/8" of each. */
function ProjectsList(props: ProjectsListProps) {
  const today = todayIn()
  const groups = groupProjects(props.projects, today)
  const rows = (projects: CalendarEvent[]) => (
    <ProjectRows {...props} projects={projects} today={today} />
  )

  return (
    <div className="flex flex-col gap-5">
      <a
        href={hashOf({ name: 'newProject' })}
        className="self-start rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        Nuovo progetto
      </a>

      {props.projects.length === 0 && (
        <p className="text-slate-600">
          Nessun progetto. Un progetto è un evento con le sue sezioni: cose da
          fare, elenchi, appunti (per esempio un trasloco o una vacanza).
        </p>
      )}

      {groups.current.length > 0 && (
        <section aria-label="In corso" className="flex flex-col gap-2">
          <h2 className="font-semibold">In corso</h2>
          {rows(groups.current)}
        </section>
      )}
      {groups.upcoming.length > 0 && (
        <section aria-label="Prossimi" className="flex flex-col gap-2">
          <h2 className="font-semibold">Prossimi</h2>
          {rows(groups.upcoming)}
        </section>
      )}
      {groups.past.length > 0 && (
        <details className="flex flex-col gap-2">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            {`Passati (${groups.past.length})`}
          </summary>
          {rows(groups.past)}
        </details>
      )}
    </div>
  )
}

function ProjectRows({
  projects,
  calendars,
  sections,
  items,
  today,
}: ProjectsListProps & { today: LocalDate }) {
  return (
    <ul className="flex flex-col">
      {projects.map((project) => {
        const calendar = calendars.find((c) => c.id === project.calendarId)
        const own = sections.filter((s) => s.eventId === project.id)
        const progress = progressOf(own, items)
        return (
          <li key={project.id}>
            <a
              href={hashOf({ name: 'project', eventId: project.id })}
              className="flex min-h-11 items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
            >
              <span
                aria-hidden="true"
                className={`mt-1.5 size-3 shrink-0 rounded-full ${colorBackground(project.color ?? calendar?.color ?? NO_CALENDAR_COLOR)}`}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="wrap-break-word">
                  {calendar && <span aria-hidden="true">{calendar.icon} </span>}
                  {project.title}
                </span>
                <span className="text-sm text-slate-600 first-letter:uppercase">
                  {projectSpan(project, today)}
                </span>
              </span>
              {progress.total > 0 && (
                <span className="shrink-0 text-sm text-slate-600">
                  <span aria-hidden="true">{`${progress.done}/${progress.total}`}</span>
                  <span className="sr-only">{`, ${progress.done} di ${progress.total} fatte`}</span>
                </span>
              )}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
