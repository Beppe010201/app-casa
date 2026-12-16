import { FIELD_TYPE_LABELS, type FieldSpec } from '@/lib/fields/fields.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'
import type { CalendarTemplatePayload } from '@/lib/templates/calendarTemplate.ts'
import type { EventTemplatePayload } from '@/lib/templates/eventTemplate.ts'
import { eventTemplateWhen } from './templateSummaries.ts'

function FieldList({ fields }: { fields: readonly FieldSpec[] }) {
  if (fields.length === 0) return null
  return (
    <div>
      <p className="font-medium">Campi</p>
      <ul className="list-disc pl-5">
        {fields.map((field) => (
          <li key={field.key} className="wrap-break-word">
            {`${field.label} (${FIELD_TYPE_LABELS[field.type].toLowerCase()}${field.required ? ', obbligatorio' : ''})`}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The content of an event template, read only. */
export function EventTemplateDetails({
  content,
}: {
  content: EventTemplatePayload
}) {
  const { event, sections } = content
  return (
    <div className="flex flex-col gap-2">
      <p>
        <span className="font-medium">{event.title}</span>
        {` · ${eventTemplateWhen(event)}`}
      </p>
      {event.description && (
        <p className="whitespace-pre-wrap wrap-break-word text-slate-600">
          {event.description}
        </p>
      )}
      {sections.map((section, index) => (
        <div key={index}>
          <p className="font-medium wrap-break-word">{section.title}</p>
          {section.type === 'text' ? (
            section.body && (
              <p className="whitespace-pre-wrap wrap-break-word text-slate-600">
                {section.body}
              </p>
            )
          ) : section.items.length === 0 ? (
            <p className="text-slate-600">Nessuna voce.</p>
          ) : (
            <ul
              className={
                section.type === 'checklist' ? 'pl-1' : 'list-disc pl-5'
              }
            >
              {section.items.map((item, itemIndex) => {
                const amount = formatAmount(item.quantity, item.unit)
                return (
                  <li key={itemIndex} className="wrap-break-word">
                    {section.type === 'checklist' && (
                      <span aria-hidden="true">☐ </span>
                    )}
                    {item.text}
                    {amount && (
                      <span className="text-slate-600">{` · ${amount}`}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}

/** The content of a calendar template, read only. */
export function CalendarTemplateDetails({
  content,
}: {
  content: CalendarTemplatePayload
}) {
  return content.fields.length === 0 ? (
    <p className="text-slate-600">Nessun campo personalizzato.</p>
  ) : (
    <FieldList fields={content.fields} />
  )
}
