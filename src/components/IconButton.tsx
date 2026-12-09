import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  /** Read by screen readers and shown as a tooltip: the icon alone says nothing. */
  label: string
  icon: ReactNode
}

/**
 * A button with only an icon, for rows where text would leave no room for the
 * name. Touch area 44 × 44 px.
 */
export function IconButton({
  label,
  icon,
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-60 ${className}`}
      {...props}
    >
      {icon}
    </button>
  )
}
