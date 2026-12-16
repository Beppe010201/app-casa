import { useId } from 'react'
import { Button } from '@/components/Button.tsx'
import { eventTemplatesRepo } from '@/data/templatesRepo.ts'
import type { EventTemplate } from '@/data/types.ts'
import type { EventTemplatePayload } from '@/lib/templates/eventTemplate.ts'
import { useTemplates } from './useTemplates.ts'

export interface PickedEventTemplate {
  id: string
  content: EventTemplatePayload
}

interface EventTemplatePickerProps {
  householdId: string
  /** Templates of projects, or of the other events. */
  project: boolean
  pickedId: string | null
  onPick: (picked: PickedEventTemplate | null) => void
}

function usable(
  template: EventTemplate,
  project: boolean,
): template is EventTemplate & { content: EventTemplatePayload } {
  return template.content?.event.isProject === project
}

/** "Parti da un modello": fills the form of a new event or project. */
export function EventTemplatePicker({
  householdId,
  project,
  pickedId,
  onPick,
}: EventTemplatePickerProps) {
  const id = useId()
  const { templates, loadError, reload } = useTemplates(
    eventTemplatesRepo,
    householdId,
  )
  if (loadError) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        Modelli non caricati.
        <Button variant="link" onClick={reload}>
          Riprova
        </Button>
      </p>
    )
  }
  const choices = (templates ?? [])
    .filter((template) => usable(template, project))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  if (choices.length === 0) return null

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        Parti da un modello
      </label>
      <select
        id={id}
        value={pickedId ?? ''}
        onChange={(change) => {
          const template = choices.find((t) => t.id === change.target.value)
          onPick(
            template ? { id: template.id, content: template.content } : null,
          )
        }}
        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
      >
        <option value="">Nessun modello</option>
        {choices.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name}
          </option>
        ))}
      </select>
      {pickedId && (
        <p className="text-sm text-slate-600">
          {project
            ? 'Il modulo è compilato dal modello: scegli le date. Le sezioni del modello arrivano con il progetto.'
            : 'Il modulo è compilato dal modello: scegli il giorno.'}
        </p>
      )}
    </div>
  )
}
