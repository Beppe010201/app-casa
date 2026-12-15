import { useId } from 'react'
import { TextField } from '@/components/TextField.tsx'
import {
  inputFromValue,
  LINK_MAX_LENGTH,
  LONG_TEXT_VALUE_MAX_LENGTH,
  TEXT_VALUE_MAX_LENGTH,
  type FieldInput,
  type FieldInputs,
  type FieldSpec,
} from '@/lib/fields/fields.ts'

interface CustomFieldInputsProps {
  fields: readonly FieldSpec[]
  inputs: FieldInputs
  onChange: (inputs: FieldInputs) => void
  /** Error of each field, by key. */
  errors: Record<string, string | undefined>
}

const selectClass =
  'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base'

/** The custom fields of a calendar or list, to fill in an event or item. */
export function CustomFieldInputs({
  fields,
  inputs,
  onChange,
  errors,
}: CustomFieldInputsProps) {
  if (fields.length === 0) return null
  return (
    <div className="flex flex-col gap-4">
      {fields.map((field) => (
        <CustomFieldInput
          key={field.key}
          field={field}
          input={inputs[field.key] ?? inputFromValue(field, undefined)}
          onChange={(input) => onChange({ ...inputs, [field.key]: input })}
          error={errors[field.key]}
        />
      ))}
    </div>
  )
}

interface CustomFieldInputProps {
  field: FieldSpec
  input: FieldInput
  onChange: (input: FieldInput) => void
  error?: string
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null
}

function CustomFieldInput({
  field,
  input,
  onChange,
  error,
}: CustomFieldInputProps) {
  const id = useId()
  const errorId = `${id}-error`
  // e.g. "Costo (€, obbligatorio)"
  const extra = [
    field.type === 'number' ? field.options.unit : undefined,
    field.required ? 'obbligatorio' : undefined,
  ].filter(Boolean)
  const label =
    extra.length > 0 ? `${field.label} (${extra.join(', ')})` : field.label
  const text = typeof input === 'string' ? input : ''
  const described = error ? errorId : undefined

  switch (field.type) {
    case 'text':
    case 'link':
    case 'number':
    case 'date':
      return (
        <TextField
          label={label}
          type={
            field.type === 'date'
              ? 'date'
              : field.type === 'link'
                ? 'url'
                : 'text'
          }
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          maxLength={
            field.type === 'text'
              ? TEXT_VALUE_MAX_LENGTH
              : field.type === 'link'
                ? LINK_MAX_LENGTH
                : undefined
          }
          placeholder={field.type === 'link' ? 'https://…' : undefined}
          value={text}
          onChange={onChange}
          error={error}
          autoComplete="off"
        />
      )
    case 'long_text':
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
          <textarea
            id={id}
            value={text}
            onChange={(event) => onChange(event.target.value)}
            rows={3}
            maxLength={LONG_TEXT_VALUE_MAX_LENGTH}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
          <ErrorText id={errorId} message={error} />
        </div>
      )
    case 'boolean':
      return (
        <div className="flex flex-col gap-1">
          <label
            htmlFor={id}
            className="flex min-h-11 cursor-pointer items-center gap-3 self-start rounded-lg px-1"
          >
            <input
              id={id}
              type="checkbox"
              checked={input === true}
              onChange={(event) => onChange(event.target.checked)}
              aria-describedby={described}
              className="size-5 shrink-0 accent-teal-700"
            />
            {field.label}
          </label>
          <ErrorText id={errorId} message={error} />
        </div>
      )
    case 'single_choice':
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
          <select
            id={id}
            value={text}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
            className={selectClass}
          >
            <option value="">—</option>
            {(field.options.choices ?? []).map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
          <ErrorText id={errorId} message={error} />
        </div>
      )
    case 'multi_choice': {
      const chosen = Array.isArray(input) ? input : []
      return (
        <fieldset
          aria-describedby={described}
          className="flex min-w-0 flex-col gap-1"
        >
          <legend className="text-sm font-medium">{label}</legend>
          <div className="flex flex-wrap gap-x-4">
            {(field.options.choices ?? []).map((choice) => (
              <label
                key={choice}
                className="flex min-h-11 cursor-pointer items-center gap-2"
              >
                <input
                  type="checkbox"
                  checked={chosen.includes(choice)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...chosen, choice]
                        : chosen.filter((c) => c !== choice),
                    )
                  }
                  className="size-5 shrink-0 accent-teal-700"
                />
                <span className="wrap-break-word">{choice}</span>
              </label>
            ))}
          </div>
          <ErrorText id={errorId} message={error} />
        </fieldset>
      )
    }
  }
}
