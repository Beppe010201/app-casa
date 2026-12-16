import { useCallback, useEffect, useState } from 'react'
import type { TemplateOf } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'

/** What a templates repository offers to the screens (see templatesRepo.ts). */
export interface TemplateRepo<P> {
  listAll: (householdId: string) => Promise<TemplateOf<P>[]>
  create: (input: {
    householdId: string
    name: string
    description: string | null
    content: P
  }) => Promise<TemplateOf<P>>
  replaceContent: (id: string, content: P) => Promise<TemplateOf<P>>
}

export interface TemplatesState<P> {
  /** null while being read, or if reading failed. */
  templates: TemplateOf<P>[] | null
  loadError: string | undefined
  reload: () => void
  /** Puts a saved or changed template in the list (no realtime for templates). */
  put: (template: TemplateOf<P>) => void
  /** Takes a deleted template out of the list. */
  drop: (id: string) => void
}

/**
 * The templates of one kind (events or calendars). Read each time the screen
 * opens; they are used only with a connection, so no copy on the device.
 */
export function useTemplates<P>(
  repo: Pick<TemplateRepo<P>, 'listAll'>,
  householdId: string,
): TemplatesState<P> {
  const [templates, setTemplates] = useState<TemplateOf<P>[] | null>(null)
  const [loadError, setLoadError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    repo
      .listAll(householdId)
      .then((rows) => {
        if (!current) return
        setTemplates(rows)
        setLoadError(undefined)
      })
      .catch((caught: unknown) => {
        if (current) setLoadError(errorMessage(caught))
      })
    return () => {
      current = false
    }
  }, [repo, householdId, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const put = useCallback((template: TemplateOf<P>) => {
    setTemplates((rows) =>
      rows === null
        ? [template]
        : [...rows.filter((row) => row.id !== template.id), template],
    )
  }, [])

  const drop = useCallback((id: string) => {
    setTemplates((rows) => rows && rows.filter((row) => row.id !== id))
  }, [])

  return { templates, loadError, reload, put, drop }
}
