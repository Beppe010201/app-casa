import { useEffect, useId, useRef, useState, type ComponentProps } from 'react'
import { flushSync } from 'react-dom'
import { TextField } from './TextField.tsx'

type PasswordFieldProps = Omit<
  ComponentProps<typeof TextField>,
  'type' | 'trailing' | 'autoComplete' | 'id'
> & {
  /** Tells password managers whether to fill a saved password or offer a new one. */
  autoComplete: 'current-password' | 'new-password'
}

/**
 * Password input with an eye button to show or hide what was typed.
 * Hidden by default, and hidden again when the form is sent.
 */
export function PasswordField(props: PasswordFieldProps) {
  const inputId = useId()
  const [visible, setVisible] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Hide the password before the form is sent: some browsers offer to save a
  // password only from a field of type "password", and it should not stay on
  // screen. This listener sits on the form itself, so it runs before the
  // app's own submit handler.
  useEffect(() => {
    const form = buttonRef.current?.form
    if (!form) return
    const hide = () => flushSync(() => setVisible(false))
    form.addEventListener('submit', hide)
    return () => form.removeEventListener('submit', hide)
  }, [])

  return (
    <TextField
      {...props}
      id={inputId}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Nascondi password' : 'Mostra password'}
          aria-controls={inputId}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-r-lg text-slate-600 outline-none hover:text-slate-900 focus-visible:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      }
    />
  )
}

const iconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const

/** Open eye: "show". */
function EyeIcon() {
  return (
    <svg {...iconProps} data-icon="eye">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

/** Crossed-out eye: "hide". */
function EyeOffIcon() {
  return (
    <svg {...iconProps} data-icon="eye-off">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M3 3l18 18" />
    </svg>
  )
}
