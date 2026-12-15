import { shownValues, type FieldSpec } from '@/lib/fields/fields.ts'

interface CustomFieldValuesProps {
  fields: readonly FieldSpec[]
  /** The custom_fields of the event or item. */
  values: unknown
}

/**
 * The filled-in custom fields, as rows of a <dl> (inside the page's list of
 * details). Links open in a new tab, without access to this page.
 */
export function CustomFieldRows({ fields, values }: CustomFieldValuesProps) {
  return (
    <>
      {shownValues(fields, values).map((value) => (
        <div key={value.key}>
          <dt className="text-sm font-medium text-slate-600">{value.label}</dt>
          <dd className="whitespace-pre-wrap wrap-break-word">
            {value.href ? (
              <a
                href={value.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-800 underline underline-offset-2"
              >
                {value.text}
              </a>
            ) : (
              value.text
            )}
          </dd>
        </div>
      ))}
    </>
  )
}
