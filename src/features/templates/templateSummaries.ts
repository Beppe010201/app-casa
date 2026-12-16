// One-line summaries of event and calendar templates (Settings → Modelli).

import type { CalendarTemplatePayload } from '@/lib/templates/calendarTemplate.ts'
import type { EventTemplatePayload } from '@/lib/templates/eventTemplate.ts'

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`
}

/** E.g. "Progetto · Casa · 3 sezioni" or "Evento · Casa · si ripete". */
export function eventTemplateSummary(content: EventTemplatePayload): string {
  const { event, sections } = content
  const parts = [event.isProject ? 'Progetto' : 'Evento']
  if (event.calendarName) parts.push(event.calendarName)
  if (event.isProject) parts.push(count(sections.length, 'sezione', 'sezioni'))
  else if (event.rrule) parts.push('si ripete')
  return parts.join(' · ')
}

/** How long the event lasts, e.g. "Tutto il giorno, 3 giorni". */
export function eventTemplateWhen(
  event: EventTemplatePayload['event'],
): string {
  if (event.allDay) {
    const days = event.days ?? 1
    return days === 1
      ? 'Tutto il giorno'
      : `Tutto il giorno, ${count(days, 'giorno', 'giorni')}`
  }
  const minutes = event.minutes ?? 0
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const length = [
    hours > 0 ? count(hours, 'ora', 'ore') : '',
    rest > 0 ? `${rest} min` : '',
  ]
    .filter(Boolean)
    .join(' e ')
  return length
    ? `Alle ${event.startTime ?? ''}, per ${length}`
    : `Alle ${event.startTime ?? ''}`
}

/** E.g. "🔧 · eventi da spuntare · 3 campi". */
export function calendarTemplateSummary(
  content: CalendarTemplatePayload,
): string {
  const parts = [content.calendar.icon]
  if (content.calendar.trackDone) parts.push('eventi da spuntare')
  parts.push(
    content.fields.length === 0
      ? 'nessun campo'
      : count(content.fields.length, 'campo', 'campi'),
  )
  return parts.join(' · ')
}
