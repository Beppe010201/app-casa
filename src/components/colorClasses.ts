// Background class for each palette color. The CSP forbids inline styles
// (style-src 'self'), so every color is a fixed Tailwind class written here in
// full: Tailwind generates only the classes it finds in the source.

const BACKGROUNDS: Record<string, string> = {
  '#dc2626': 'bg-[#dc2626]',
  '#ea580c': 'bg-[#ea580c]',
  '#d97706': 'bg-[#d97706]',
  '#65a30d': 'bg-[#65a30d]',
  '#16a34a': 'bg-[#16a34a]',
  '#0d9488': 'bg-[#0d9488]',
  '#0891b2': 'bg-[#0891b2]',
  '#2563eb': 'bg-[#2563eb]',
  '#4f46e5': 'bg-[#4f46e5]',
  '#9333ea': 'bg-[#9333ea]',
  '#db2777': 'bg-[#db2777]',
  '#57534e': 'bg-[#57534e]',
}

/** Background class of a palette color; one outside the palette (written by hand in the database) is shown grey. */
export function colorBackground(color: string | null): string {
  return (color && BACKGROUNDS[color]) || 'bg-slate-400'
}
