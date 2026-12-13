// "Choose one of many" as a grid (emoji, colors), following the ARIA radio
// group pattern: Tab enters and leaves the grid in one step; inside, the arrow
// keys move and choose (up/down by a whole row), Home/End go to the ends.

import { useRef, type KeyboardEvent, type ReactNode } from 'react'

interface RadioGridProps<T> {
  /** Name of the group, read by screen readers. */
  label: string
  options: readonly T[]
  /** Key of the chosen option, or null. */
  value: string | null
  getKey: (option: T) => string
  getLabel: (option: T) => string
  onChange: (option: T) => void
  /** Grid columns of `className`; up/down use it only without a layout. */
  columns: number
  /** Grid classes, e.g. "grid grid-cols-8 gap-1". */
  className: string
  renderOption: (option: T, checked: boolean) => ReactNode
  optionClassName: (option: T, checked: boolean) => string
}

export function RadioGrid<T>({
  label,
  options,
  value,
  getKey,
  getLabel,
  onChange,
  columns,
  className,
  renderOption,
  optionClassName,
}: RadioGridProps<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const checkedIndex = options.findIndex((option) => getKey(option) === value)
  // The one reachable with Tab: the chosen one, or the first
  const tabbable = checkedIndex >= 0 ? checkedIndex : 0

  /**
   * The option in the row above or below, as laid out on screen (the grid can
   * have fewer columns with large text, or an option spanning a whole row).
   * Without a layout (tests) it falls back to `columns`.
   */
  function vertical(index: number, direction: -1 | 1): number {
    const boxes = buttons.current.map((button) =>
      button?.getBoundingClientRect(),
    )
    const here = boxes[index]
    if (!here || here.height === 0) {
      return Math.min(Math.max(index + direction * columns, 0), last)
    }
    const centre = (box: DOMRect) => box.left + box.width / 2
    let best = index
    let bestRow = Infinity
    let bestGap = Infinity
    boxes.forEach((box, other) => {
      if (!box) return
      const row = (box.top - here.top) * direction
      if (row < 1) return
      const gap = Math.abs(centre(box) - centre(here))
      if (row < bestRow - 1 || (Math.abs(row - bestRow) < 1 && gap < bestGap)) {
        best = other
        bestRow = row
        bestGap = gap
      }
    })
    return best
  }

  const last = options.length - 1

  function onKeyDown(event: KeyboardEvent, index: number) {
    let next: number
    switch (event.key) {
      case 'ArrowRight':
        next = Math.min(index + 1, last)
        break
      case 'ArrowLeft':
        next = Math.max(index - 1, 0)
        break
      case 'ArrowDown':
        next = vertical(index, 1)
        break
      case 'ArrowUp':
        next = vertical(index, -1)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    if (next === index) return
    onChange(options[next]!)
    buttons.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((option, index) => {
        const checked = index === checkedIndex
        return (
          <button
            key={getKey(option)}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={getLabel(option)}
            tabIndex={index === tabbable ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={optionClassName(option, checked)}
          >
            {renderOption(option, checked)}
          </button>
        )
      })}
    </div>
  )
}
