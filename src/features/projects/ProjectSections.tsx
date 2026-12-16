import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { Notice } from '@/components/Notice.tsx'
import { NeedsConnection } from '@/components/OnlineOnly.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { projectSectionsRepo } from '@/data/projectSectionsRepo.ts'
import type {
  CalendarEvent,
  ProjectSection,
  SectionItem,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import {
  hasItems,
  MAX_SECTION_ITEMS,
  MAX_SECTIONS,
  progressOf,
  SECTION_TYPE_LABELS,
  SECTION_TYPES,
  type SectionType,
} from '@/lib/projects/sections.ts'
import { moveRow, nextPosition } from '@/lib/shopping/ordering.ts'
import {
  formatAmount,
  formatQuantity,
  UNIT_SUGGESTIONS,
} from '@/lib/shopping/quantity.ts'
import { useOnline } from '@/lib/useOnline.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  sectionBodySchema,
  sectionItemFormSchema,
  sectionTitleSchema,
  type SectionItemFormInput,
} from '@/lib/validation/projectForms.ts'

interface ProjectSectionsProps {
  householdId: string
  project: CalendarEvent
  /** All sections and items of the house: those of this project are shown. */
  sections: readonly ProjectSection[]
  items: readonly SectionItem[]
  apply: (change: CalendarChange) => void
  /** Checking an item also works without a connection (queue). */
  onCheck: (item: SectionItem, checked: boolean) => void
}

const moveButton =
  'flex h-11 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent'

const selectClass =
  'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base'

const byPosition = <T extends { position: number }>(rows: readonly T[]) =>
  [...rows].sort((a, b) => a.position - b.position)

/** The sections of a project: checklists, lists and texts. */
export function ProjectSections({
  householdId,
  project,
  sections: allSections,
  items: allItems,
  apply,
  onCheck,
}: ProjectSectionsProps) {
  const online = useOnline()
  const [adding, setAdding] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')
  const sections = byPosition(
    allSections.filter((section) => section.eventId === project.id),
  )
  const ids = new Set(sections.map((section) => section.id))
  const items = allItems.filter((item) => ids.has(item.sectionId))
  const progress = progressOf(sections, items)

  async function move(index: number, delta: -1 | 1) {
    setFailure(undefined)
    const changes = moveRow(sections, index, delta)
    if (!changes) return
    for (const change of changes) {
      const row = sections.find((section) => section.id === change.id)!
      apply({
        table: 'sections',
        kind: 'upsert',
        row: { ...row, position: change.position },
      })
    }
    const moved = sections[index]!
    setAnnouncement(
      `${moved.title}: posizione ${index + delta + 1} di ${sections.length}`,
    )
    try {
      await projectSectionsRepo.setPositions('sections', changes)
    } catch (caught) {
      setFailure(errorMessage(caught))
    }
  }

  return (
    <div className="flex flex-col gap-4 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-lg font-semibold">Sezioni</h3>
        {progress.total > 0 && (
          <span className="text-sm text-slate-600">
            {`${progress.done} di ${progress.total} fatte`}
          </span>
        )}
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
      <NeedsConnection what="cambiare le sezioni (spuntare si può anche così)" />
      {failure && <Notice kind="error">{failure}</Notice>}

      {sections.length === 0 && (
        <p className="text-slate-600">
          Nessuna sezione: aggiungine una per le cose da fare, un elenco o degli
          appunti.
        </p>
      )}

      {sections.map((section, index) => (
        <SectionBlock
          key={section.id}
          householdId={householdId}
          section={section}
          items={byPosition(
            items.filter((item) => item.sectionId === section.id),
          )}
          first={index === 0}
          last={index === sections.length - 1}
          online={online}
          apply={apply}
          onCheck={onCheck}
          onMove={(delta) => void move(index, delta)}
          onDone={setAnnouncement}
        />
      ))}

      {online &&
        (adding ? (
          <NewSectionForm
            householdId={householdId}
            project={project}
            sections={sections}
            apply={apply}
            onClose={() => setAdding(false)}
            onDone={setAnnouncement}
          />
        ) : sections.length < MAX_SECTIONS ? (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => setAdding(true)}
          >
            Aggiungi sezione
          </Button>
        ) : (
          <p className="text-sm text-slate-600">
            Al massimo {MAX_SECTIONS} sezioni.
          </p>
        ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// A new section
// ---------------------------------------------------------------------------

interface NewSectionFormProps {
  householdId: string
  project: CalendarEvent
  sections: readonly ProjectSection[]
  apply: (change: CalendarChange) => void
  onClose: () => void
  onDone: (message: string) => void
}

function NewSectionForm({
  householdId,
  project,
  sections,
  apply,
  onClose,
  onDone,
}: NewSectionFormProps) {
  const typeId = useId()
  const [title, setTitle] = useState('')
  const [type, setType] = useState<SectionType>('checklist')
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = sectionTitleSchema.safeParse(title)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      const saved = await projectSectionsRepo.createSection({
        householdId,
        eventId: project.id,
        title: parsed.data,
        type,
        body: null,
        position: nextPosition(sections),
      })
      apply({ table: 'sections', kind: 'upsert', row: saved })
      onDone(`Sezione ${saved.title} aggiunta`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label="Nuova sezione"
      className="flex flex-col gap-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Titolo"
        value={title}
        onChange={setTitle}
        error={error}
        autoComplete="off"
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={typeId} className="text-sm font-medium">
          Tipo
        </label>
        <select
          id={typeId}
          value={type}
          onChange={(event) => setType(event.target.value as SectionType)}
          className={selectClass}
        >
          {SECTION_TYPES.map((value) => (
            <option key={value} value={value}>
              {SECTION_TYPE_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Aggiungi sezione
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Annulla
        </Button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// One section
// ---------------------------------------------------------------------------

interface SectionBlockProps {
  householdId: string
  section: ProjectSection
  /** Its items, in order. */
  items: SectionItem[]
  first: boolean
  last: boolean
  online: boolean
  apply: (change: CalendarChange) => void
  onCheck: (item: SectionItem, checked: boolean) => void
  onMove: (delta: -1 | 1) => void
  onDone: (message: string) => void
}

function SectionBlock({
  householdId,
  section,
  items,
  first,
  last,
  online,
  apply,
  onCheck,
  onMove,
  onDone,
}: SectionBlockProps) {
  const [editing, setEditing] = useState<'title' | 'body' | string>()
  const [adding, setAdding] = useState(false)

  return (
    <section
      aria-label={section.title}
      className="flex flex-col gap-2 rounded-lg p-3 ring-1 ring-slate-200"
    >
      {editing === 'title' ? (
        <SectionTitleForm
          section={section}
          items={items}
          apply={apply}
          onClose={() => setEditing(undefined)}
          onDone={onDone}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-1">
          <h4 className="min-w-0 flex-[1_1_9rem] font-medium wrap-break-word">
            {section.title}
          </h4>
          {online && (
            <span className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end">
              <button
                type="button"
                disabled={first}
                onClick={() => onMove(-1)}
                aria-label={`Sposta su: ${section.title}`}
                className={moveButton}
              >
                <span aria-hidden="true">↑</span>
              </button>
              <button
                type="button"
                disabled={last}
                onClick={() => onMove(1)}
                aria-label={`Sposta giù: ${section.title}`}
                className={moveButton}
              >
                <span aria-hidden="true">↓</span>
              </button>
              <IconButton
                label={`Modifica la sezione ${section.title}`}
                icon={<PencilIcon />}
                onClick={() => setEditing('title')}
              />
            </span>
          )}
        </div>
      )}

      {section.type === 'text' ? (
        editing === 'body' ? (
          <SectionBodyForm
            section={section}
            apply={apply}
            onClose={() => setEditing(undefined)}
          />
        ) : (
          <>
            {section.body ? (
              <p className="whitespace-pre-wrap wrap-break-word">
                {section.body}
              </p>
            ) : (
              <p className="text-sm text-slate-600">Ancora niente.</p>
            )}
            {online && (
              <Button
                variant="link"
                className="self-start"
                onClick={() => setEditing('body')}
              >
                Modifica il testo
              </Button>
            )}
          </>
        )
      ) : (
        <>
          {items.length === 0 && (
            <p className="text-sm text-slate-600">Nessuna voce.</p>
          )}
          <ul className="flex flex-col">
            {items.map((item) => (
              <li key={item.id}>
                {editing === item.id ? (
                  <SectionItemForm
                    householdId={householdId}
                    section={section}
                    item={item}
                    items={items}
                    apply={apply}
                    onClose={() => setEditing(undefined)}
                  />
                ) : (
                  <SectionItemRow
                    section={section}
                    item={item}
                    canEdit={online}
                    onCheck={onCheck}
                    onEdit={() => setEditing(item.id)}
                  />
                )}
              </li>
            ))}
          </ul>
          {online &&
            hasItems(section.type) &&
            (adding ? (
              <SectionItemForm
                householdId={householdId}
                section={section}
                items={items}
                apply={apply}
                onClose={() => setAdding(false)}
              />
            ) : items.length < MAX_SECTION_ITEMS ? (
              <Button
                variant="link"
                className="self-start"
                onClick={() => setAdding(true)}
              >
                Aggiungi voce
              </Button>
            ) : null)}
        </>
      )}
    </section>
  )
}

interface SectionItemRowProps {
  section: ProjectSection
  item: SectionItem
  canEdit: boolean
  onCheck: (item: SectionItem, checked: boolean) => void
  onEdit: () => void
}

function SectionItemRow({
  section,
  item,
  canEdit,
  onCheck,
  onEdit,
}: SectionItemRowProps) {
  const id = useId()
  const amount = formatAmount(item.quantity, item.unit)
  const struck = item.checked ? 'text-slate-400 line-through' : ''
  const text = (
    <span className={`min-w-0 flex-1 wrap-break-word ${struck}`}>
      {item.text}
      {amount && <span className="text-slate-600">{` · ${amount}`}</span>}
    </span>
  )
  return (
    <div className="flex flex-wrap items-stretch gap-x-1">
      {section.type === 'checklist' ? (
        <label
          htmlFor={id}
          className="flex min-h-11 min-w-0 flex-[1_1_9rem] cursor-pointer items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-50"
        >
          <input
            id={id}
            type="checkbox"
            checked={item.checked}
            onChange={(event) => onCheck(item, event.target.checked)}
            className="mt-1 size-5 shrink-0 accent-teal-700"
          />
          {text}
        </label>
      ) : (
        <span className="flex min-h-11 min-w-0 flex-[1_1_9rem] items-start gap-2 px-2 py-2">
          <span aria-hidden="true" className="text-slate-400">
            •
          </span>
          {text}
        </span>
      )}
      {canEdit && (
        <IconButton
          label={`Modifica ${item.text}`}
          icon={<PencilIcon />}
          onClick={onEdit}
          className="ml-auto"
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Forms of a section
// ---------------------------------------------------------------------------

interface SectionTitleFormProps {
  section: ProjectSection
  items: readonly SectionItem[]
  apply: (change: CalendarChange) => void
  onClose: () => void
  onDone: (message: string) => void
}

/** Rename the section, or delete it with its items (asks first). */
function SectionTitleForm({
  section,
  items,
  apply,
  onClose,
  onDone,
}: SectionTitleFormProps) {
  const [title, setTitle] = useState(section.title)
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = sectionTitleSchema.safeParse(title)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy('save')
    try {
      const saved = await projectSectionsRepo.updateSection(section.id, {
        title: parsed.data,
      })
      apply({ table: 'sections', kind: 'upsert', row: saved })
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    setFailure(undefined)
    setBusy('delete')
    try {
      await projectSectionsRepo.removeSection(section.id)
      // Its items go with it (database cascade)
      for (const item of items) {
        apply({ table: 'sectionItems', kind: 'delete', id: item.id })
      }
      apply({ table: 'sections', kind: 'delete', id: section.id })
      onDone(`Sezione ${section.title} eliminata`)
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={`Modifica la sezione ${section.title}`}
      className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Titolo della sezione"
        value={title}
        onChange={setTitle}
        error={error}
        autoComplete="off"
      />
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          Salva
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={onClose}>
          Annulla
        </Button>
        {!confirmDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina sezione
          </Button>
        )}
      </div>
      {confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            {items.length === 0
              ? `Eliminare la sezione “${section.title}”?`
              : `Eliminare la sezione “${section.title}” con le sue ${items.length === 1 ? 'voce' : `${items.length} voci`}?`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={busy === 'delete'}
              disabled={!!busy}
              onClick={() => void remove()}
            >
              Sì, elimina
            </Button>
            <Button
              variant="secondary"
              disabled={!!busy}
              onClick={() => setConfirmDelete(false)}
            >
              No
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}

interface SectionBodyFormProps {
  section: ProjectSection
  apply: (change: CalendarChange) => void
  onClose: () => void
}

/** The text of a "Testo" section. */
function SectionBodyForm({ section, apply, onClose }: SectionBodyFormProps) {
  const id = useId()
  const errorId = useId()
  const [body, setBody] = useState(section.body ?? '')
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = sectionBodySchema.safeParse(body)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      const saved = await projectSectionsRepo.updateSection(section.id, {
        body: parsed.data,
      })
      apply({ table: 'sections', kind: 'upsert', row: saved })
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      <label htmlFor={id} className="sr-only">
        {`Testo di ${section.title}`}
      </label>
      <textarea
        id={id}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={6}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Salva
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Annulla
        </Button>
      </div>
    </form>
  )
}

interface SectionItemFormProps {
  householdId: string
  section: ProjectSection
  /** Absent: a new item. */
  item?: SectionItem
  items: readonly SectionItem[]
  apply: (change: CalendarChange) => void
  onClose: () => void
}

/** Add or change an item (lists: with quantity and unit), or delete it. */
function SectionItemForm({
  householdId,
  section,
  item,
  items,
  apply,
  onClose,
}: SectionItemFormProps) {
  const unitListId = useId()
  const withAmount = section.type === 'list'
  const [form, setForm] = useState<SectionItemFormInput>({
    text: item?.text ?? '',
    quantity: formatQuantity(item?.quantity ?? null),
    unit: item?.unit ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const set = (key: keyof SectionItemFormInput) => (value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = sectionItemFormSchema.safeParse(
      withAmount ? form : { ...form, quantity: '', unit: '' },
    )
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy('save')
    try {
      const saved = item
        ? await projectSectionsRepo.updateItem(item.id, parsed.data)
        : await projectSectionsRepo.createItem({
            householdId,
            sectionId: section.id,
            ...parsed.data,
            position: nextPosition(items),
          })
      apply({ table: 'sectionItems', kind: 'upsert', row: saved })
      if (item) onClose()
      else {
        // Ready for the next one
        setForm({ text: '', quantity: '', unit: '' })
        setBusy(undefined)
      }
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    if (!item) return
    setFailure(undefined)
    setBusy('delete')
    try {
      await projectSectionsRepo.removeItem(item.id)
      apply({ table: 'sectionItems', kind: 'delete', id: item.id })
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={
        item ? `Modifica ${item.text}` : `Nuova voce in ${section.title}`
      }
      className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Voce"
        value={form.text}
        onChange={set('text')}
        error={errors.text}
        autoComplete="off"
      />
      {withAmount && (
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Quantità"
            value={form.quantity}
            onChange={set('quantity')}
            error={errors.quantity}
            inputMode="decimal"
            autoComplete="off"
          />
          <TextField
            label="Unità"
            value={form.unit}
            onChange={set('unit')}
            error={errors.unit}
            list={unitListId}
            autoComplete="off"
          />
          <datalist id={unitListId}>
            {UNIT_SUGGESTIONS.map((unit) => (
              <option key={unit} value={unit} />
            ))}
          </datalist>
        </div>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          {item ? 'Salva' : 'Aggiungi'}
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={onClose}>
          {item ? 'Annulla' : 'Fatto'}
        </Button>
        {item && (
          <Button
            variant="danger"
            className="ml-auto"
            busy={busy === 'delete'}
            disabled={!!busy}
            onClick={() => void remove()}
          >
            Elimina voce
          </Button>
        )}
      </div>
    </form>
  )
}
