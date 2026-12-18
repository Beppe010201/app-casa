import type { MouseEvent, ReactNode } from 'react'
import {
  BinIcon,
  CalendarIcon,
  CartIcon,
  ClipboardIcon,
  CloseIcon,
  GearIcon,
  WalletIcon,
} from '@/components/icons.tsx'
import { hashOf, sectionOf, type Route, type Section } from './routes.ts'
import { SignOutButton } from './SignOutButton.tsx'

interface MenuEntry {
  section: Section
  label: string
  icon: ReactNode
  route: Route
}

// Main sections, in menu order. New phases add theirs here.
const MAIN: MenuEntry[] = [
  {
    section: 'shopping',
    label: 'Spesa',
    icon: <CartIcon />,
    route: { name: 'lists' },
  },
  {
    section: 'calendar',
    label: 'Calendari',
    icon: <CalendarIcon />,
    route: { name: 'calendar', view: 'agenda', date: null },
  },
  {
    section: 'projects',
    label: 'Progetti',
    icon: <ClipboardIcon />,
    route: { name: 'projects' },
  },
  {
    section: 'waste',
    label: 'Differenziata',
    icon: <BinIcon />,
    route: { name: 'waste' },
  },
  {
    section: 'expenses',
    label: 'Spese',
    icon: <WalletIcon />,
    route: { name: 'expenses', month: null },
  },
]

const SETTINGS: MenuEntry = {
  section: 'settings',
  label: 'Impostazioni',
  icon: <GearIcon />,
  route: { name: 'settings' },
}

export interface NavMenuProps {
  route: Route
  householdName: string
  displayName: string
  userId: string
  /** Sections with something to check (e.g. a budget near or over): a dot. */
  alerts?: readonly Section[]
  /** Phone panel: the menu takes over the navigation (to keep Back right). */
  onNavigate?: (route: Route) => void
  /** Phone panel: shows the close button. */
  onClose?: () => void
}

/** A small red dot, with its meaning for screen readers. */
export function AlertDot() {
  return (
    <span className="flex items-center">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-red-600" />
      <span className="sr-only">(da controllare)</span>
    </span>
  )
}

/** The menu: same content on the phone panel and on the wide-screen sidebar. */
export function NavMenu({
  route,
  householdName,
  displayName,
  userId,
  alerts = [],
  onNavigate,
  onClose,
}: NavMenuProps) {
  const current = sectionOf(route)

  function link(entry: MenuEntry) {
    const active = current === entry.section
    return (
      <a
        href={hashOf(entry.route)}
        aria-current={active ? 'page' : undefined}
        onClick={
          onNavigate
            ? (event: MouseEvent) => {
                event.preventDefault()
                onNavigate(entry.route)
              }
            : undefined
        }
        className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 font-medium focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none ${
          active
            ? 'bg-teal-50 text-teal-900'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        {entry.icon}
        {entry.label}
        {alerts.includes(entry.section) && <AlertDot />}
      </a>
    )
  }

  return (
    <nav aria-label="Menu principale" className="flex h-full flex-col">
      <div className="flex min-h-14 items-center justify-between gap-2 border-b border-slate-200 px-4">
        <span className="min-w-0 font-semibold wrap-break-word">
          {householdName}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi il menu"
            className="-mr-2 flex size-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          >
            <CloseIcon />
          </button>
        )}
      </div>

      <ul className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
        {MAIN.map((entry) => (
          <li key={entry.section}>{link(entry)}</li>
        ))}
      </ul>

      <div className="flex flex-col gap-1 border-t border-slate-200 p-2">
        {link(SETTINGS)}
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3">
          <span className="min-w-0 truncate text-sm text-slate-600">
            {displayName}
          </span>
          <SignOutButton userId={userId} look="menu" />
        </div>
      </div>
    </nav>
  )
}
