// Fixed palette for categories and calendars (and, later, stores): 12 colors dark enough to
// carry white text and to be told apart. The database stores the #rrggbb value.

export interface PaletteColor {
  value: string
  /** Italian name, read by screen readers. */
  label: string
}

export const PALETTE: readonly PaletteColor[] = [
  { value: '#dc2626', label: 'Rosso' },
  { value: '#ea580c', label: 'Arancione' },
  { value: '#d97706', label: 'Ambra' },
  { value: '#65a30d', label: 'Verde lime' },
  { value: '#16a34a', label: 'Verde' },
  { value: '#0d9488', label: 'Verde acqua' },
  { value: '#0891b2', label: 'Ciano' },
  { value: '#2563eb', label: 'Blu' },
  { value: '#4f46e5', label: 'Indaco' },
  { value: '#9333ea', label: 'Viola' },
  { value: '#db2777', label: 'Rosa' },
  { value: '#57534e', label: 'Grigio' },
]

/** Same rule as the database CHECK: lowercase #rrggbb. */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/.test(value)
}

/** Italian name of a palette color, or the raw value for colors outside it. */
export function colorLabel(value: string): string {
  return PALETTE.find((color) => color.value === value)?.label ?? value
}
