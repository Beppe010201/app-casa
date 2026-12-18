// Phone menu: a ☰ button and a panel sliding in from the left.
//
// The panel is the browser's own <dialog> opened with showModal(): it keeps
// the keyboard inside, makes the page below unusable, closes with Esc and gives
// the focus back to ☰. No library.
//
// Back button: opening adds a step to the history (same address), so Back
// closes the panel instead of leaving the page. Choosing a page replaces that
// step, so afterwards Back returns to the page shown before.

import { useCallback, useEffect, useRef, useState } from 'react'
import { MenuIcon } from '@/components/icons.tsx'
import { NavMenu, type NavMenuProps } from './NavMenu.tsx'
import { hashOf, type Route } from './routes.ts'
import { navigate } from './useRoute.ts'

/** Same width where the sidebar becomes always visible (Tailwind lg). */
export const WIDE_SCREEN = '(min-width: 1024px)'

type MobileMenuProps = Omit<NavMenuProps, 'onNavigate' | 'onClose'>

export function MobileMenu(menu: MobileMenuProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  const hide = useCallback(() => {
    if (dialog.current?.open) dialog.current.close()
    setOpen(false)
  }, [])

  function show() {
    window.history.pushState({ menu: true }, '')
    dialog.current?.showModal()
    setOpen(true)
  }

  /** Tap outside, ✕, Esc: going back closes the panel (see popstate). */
  const requestClose = useCallback(() => {
    window.history.back()
  }, [])

  function choose(route: Route) {
    hide()
    if (hashOf(route) === window.location.hash) {
      // Same page: only remove the menu step
      window.history.back()
    } else {
      navigate(route, { replace: true })
    }
  }

  // Back button (or requestClose) while open
  useEffect(() => {
    if (!open) return
    const onPop = () => {
      hide()
      button.current?.focus()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [open, hide])

  // Turned into a wide screen (window resized, tablet rotated): the sidebar
  // is visible, the panel is not needed
  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(WIDE_SCREEN)
    const onChange = () => {
      if (query.matches) requestClose()
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [open, requestClose])

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={show}
        aria-label={
          menu.alerts?.length ? 'Apri il menu (da controllare)' : 'Apri il menu'
        }
        aria-expanded={open}
        aria-controls="mobile-menu"
        className="relative flex size-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
      >
        <MenuIcon />
        {menu.alerts?.length ? (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2.5 rounded-full bg-red-600"
          />
        ) : null}
      </button>
      <dialog
        id="mobile-menu"
        ref={dialog}
        aria-label="Menu"
        // Esc: the browser would close it by itself; go back instead, so the
        // history step goes away too
        onCancel={(event) => {
          event.preventDefault()
          requestClose()
        }}
        // A click on the dialog itself (not on its content) is a tap outside
        onClick={(event) => {
          if (event.target === event.currentTarget) requestClose()
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white p-0 text-slate-900 shadow-xl transition-transform duration-200 backdrop:bg-slate-900/40 starting:open:-translate-x-full motion-reduce:transition-none"
      >
        {/* Always rendered (a closed dialog is hidden): showModal() then
            finds something to focus */}
        <NavMenu {...menu} onNavigate={choose} onClose={requestClose} />
      </dialog>
    </>
  )
}
