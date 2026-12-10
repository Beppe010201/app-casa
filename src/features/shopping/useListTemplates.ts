import { useCallback, useContext, useEffect, useState } from 'react'
import { DataError } from '@/data/errors.ts'
import { localStore } from '@/data/local/localStore.ts'
import { templatesRepo } from '@/data/templatesRepo.ts'
import type { ListTemplate } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import type { ListTemplatePayload } from '@/lib/shopping/templatePayload.ts'
import { ShoppingUserContext } from './shoppingUser.ts'

export interface ListTemplatesState {
  /** null while being read, or if reading failed. */
  templates: ListTemplate[] | null
  loadError: string | undefined
  reload: () => void
  /** Puts a saved or changed template in the list (no realtime for templates). */
  put: (template: ListTemplate) => void
  drop: (id: string) => void
}

/**
 * The list templates of the house. Not in realtime (they change rarely): read
 * again each time the screen that uses them opens. A copy stays on the
 * device: without a connection they can still be seen (not changed).
 */
export function useListTemplates(householdId: string): ListTemplatesState {
  const [templates, setTemplates] = useState<ListTemplate[] | null>(null)
  const [loadError, setLoadError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const userId = useContext(ShoppingUserContext)

  useEffect(() => {
    let current = true
    const local = userId ? localStore.forUser(userId) : null
    async function load() {
      const saved = (await local?.readTemplates().catch(() => null)) ?? null
      if (!current) return
      if (saved) setTemplates((rows) => rows ?? saved)
      try {
        const rows = await templatesRepo.listAll(householdId)
        if (!current) return
        setTemplates(rows)
        setLoadError(undefined)
        await local?.saveTemplates(rows).catch(() => undefined)
      } catch (caught) {
        if (!current) return
        // Without a connection the copy on the device stays, without errors
        const offline = caught instanceof DataError && caught.code === 'network'
        if (!(saved && offline)) setLoadError(errorMessage(caught))
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [householdId, userId, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const put = useCallback((template: ListTemplate) => {
    setTemplates((rows) =>
      rows === null
        ? [template]
        : [...rows.filter((row) => row.id !== template.id), template],
    )
  }, [])
  const drop = useCallback((id: string) => {
    setTemplates((rows) => rows?.filter((row) => row.id !== id) ?? null)
  }, [])

  return { templates, loadError, reload, put, drop }
}

/** Template whose content can be read. */
export type ReadableTemplate = ListTemplate & { content: ListTemplatePayload }

export function isReadable(
  template: ListTemplate,
): template is ReadableTemplate {
  return template.content !== null
}

export const itemCount = (count: number) =>
  count === 1 ? '1 voce' : `${count} voci`

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

/** By name, as in every list of the app. */
export function sortTemplates<T extends ListTemplate>(
  templates: readonly T[],
): T[] {
  return [...templates].sort((a, b) => collator.compare(a.name, b.name))
}
