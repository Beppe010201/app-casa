import { useId } from 'react'
import { RadioGrid } from '@/components/RadioGrid.tsx'
import { PALETTE } from '@/lib/shopping/palette.ts'
import { categoryBackground } from './categoryColors.ts'

interface ColorPickerProps {
  value: string
  onChange: (color: string) => void
  error?: string
}

/** One of the 12 palette colors; each has its Italian name for screen readers. */
export function ColorPicker({ value, onChange, error }: ColorPickerProps) {
  const titleId = useId()
  const errorId = useId()
  return (
    <fieldset
      aria-labelledby={titleId}
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-2"
    >
      <legend id={titleId} className="text-sm font-medium">
        Colore
      </legend>
      <RadioGrid
        label="Colori"
        options={PALETTE}
        value={value}
        getKey={(color) => color.value}
        getLabel={(color) => color.label}
        onChange={(color) => onChange(color.value)}
        columns={6}
        className="grid grid-cols-6 gap-2 sm:max-w-sm"
        renderOption={(_, checked) =>
          checked ? (
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="m5 12 5 5 9-10" />
            </svg>
          ) : null
        }
        optionClassName={(color, checked) =>
          `flex aspect-square min-h-11 items-center justify-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none ${categoryBackground(color.value)} ${
            checked ? 'ring-2 ring-slate-900 ring-offset-2' : ''
          }`
        }
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  )
}
