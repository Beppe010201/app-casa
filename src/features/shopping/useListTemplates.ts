import { useCallback, useEffect, useState } from 'react'
import { templatesRepo } from '@/data/templatesRepo.ts'
import type { ListTemplate } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import type { ListTemplatePayload } from '@/lib/shopping/templatePayload.ts'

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
 * again each time the screen that uses them opens.
 */
export function useListTemplates(householdId: string): ListTemplatesState {
  const [templates, setTemplates] = useState<ListTemplate[] | null>(null)
  const [loadError, setLoadError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    templatesRepo.listAll(householdId).then(
      (rows) => {
        if (!current) return
        setTemplates(rows)
        setLoadError(undefined)
      },
      (caught: unknown) => {
        if (current) setLoadError(errorMessage(caught))
      },
    )
    return () => {
      current = false
    }
  }, [householdId, attempt])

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
