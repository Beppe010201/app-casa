import { useId } from 'react'
import { RadioGrid } from '@/components/RadioGrid.tsx'
import { colorLabel, PALETTE, type PaletteColor } from '@/lib/palette.ts'
import { colorBackground } from './colorClasses.ts'

interface ColorPickerProps {
  /** A palette color, or '' for the inherited color (see `inherit`). */
  value: string
  onChange: (color: string) => void
  error?: string
  /**
   * Offer first "Come il calendario": no color of its own, `inherit` is the
   * color shown instead (e.g. an event that follows its calendar).
   */
  inherit?: string
}

const INHERIT = ''

function CheckMark() {
  return (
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
  )
}

/**
 * One of the 12 palette colors; each has its Italian name for screen readers.
 * As many columns as fit (6 on wide screens): with large text on a narrow
 * phone the circles go on more rows instead of overlapping.
 */
export function ColorPicker({
  value,
  onChange,
  error,
  inherit,
}: ColorPickerProps) {
  const titleId = useId()
  const errorId = useId()
  const options: readonly PaletteColor[] =
    inherit === undefined
      ? PALETTE
      : [
          {
            value: INHERIT,
            label: `Come il calendario (${colorLabel(inherit)})`,
          },
          ...PALETTE,
        ]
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
        options={options}
        value={value}
        getKey={(color) => color.value}
        getLabel={(color) => color.label}
        onChange={(color) => onChange(color.value)}
        columns={6}
        className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 sm:max-w-sm sm:grid-cols-6"
        renderOption={(color, checked) =>
          color.value === INHERIT ? (
            <>
              <span
                className={`size-5 shrink-0 rounded-full ${colorBackground(inherit ?? '')}`}
                aria-hidden="true"
              />
              <span aria-hidden="true">Come il calendario</span>
              {checked && <CheckMark />}
            </>
          ) : checked ? (
            <CheckMark />
          ) : null
        }
        optionClassName={(color, checked) =>
          color.value === INHERIT
            ? `col-span-full flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-3 text-left focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none ${
                checked ? 'ring-2 ring-slate-900 ring-offset-2' : ''
              }`
            : `flex aspect-square min-h-11 items-center justify-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none ${colorBackground(color.value)} ${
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
