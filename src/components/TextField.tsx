import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react'

interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'onChange' | 'value'
> {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  /** Fixed id for the input (default: generated). */
  id?: string
  /**
   * Element shown at the right of the input, inside the same border (e.g. a
   * button). It sits next to the input, not over it, so it never covers the
   * icons that password managers draw inside the field.
   */
  trailing?: ReactNode
  /** The input itself (e.g. to move the focus back to it). */
  ref?: Ref<HTMLInputElement>
}

/** Labelled input; the error is announced by screen readers. */
export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  id: fixedId,
  trailing,
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId()
  const id = fixedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  const border = error ? 'border-red-600' : 'border-slate-300'

  const input = (
    <input
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={
        trailing
          ? 'min-w-0 flex-1 rounded-l-lg bg-transparent px-3 py-2 text-base outline-none'
          : `w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus:ring-2 focus:ring-teal-600 ${border}`
      }
      {...inputProps}
    />
  )

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {trailing ? (
        <div
          className={`flex items-stretch rounded-lg border focus-within:ring-2 focus-within:ring-teal-600 ${border}`}
        >
          {input}
          {trailing}
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
