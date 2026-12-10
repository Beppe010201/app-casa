import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { RadioGrid } from '@/components/RadioGrid.tsx'
import { TextField } from '@/components/TextField.tsx'
import { isSingleEmoji } from '@/lib/emoji/emoji.ts'
import {
  emojiCatalog,
  type CatalogEmoji,
  type EmojiGroupId,
} from '@/lib/emoji/catalog.ts'
import { searchKey } from '@/lib/shopping/suggestions.ts'

interface EmojiPickerProps {
  value: string
  onChange: (emoji: string) => void
  error?: string
  /** Group shown first (the others follow). */
  firstGroup?: EmojiGroupId
}

const SEARCH_EXAMPLES: Record<EmojiGroupId, string> = {
  'food-home': 'Es. pane, frutta, igiene',
  calendar: 'Es. medico, auto, compleanno',
}

function matches(entry: CatalogEmoji, query: string): boolean {
  return searchKey(`${entry.name} ${entry.keywords ?? ''}`).includes(query)
}

/**
 * Emoji for a category or a calendar: a grid of emoji (the page's own group
 * first) with search by Italian name, or any other emoji typed or pasted.
 */
export function EmojiPicker({
  value,
  onChange,
  error,
  firstGroup = 'food-home',
}: EmojiPickerProps) {
  const titleId = useId()
  const errorId = useId()
  const [search, setSearch] = useState('')
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState<string>()

  const catalog = useMemo(() => emojiCatalog(firstGroup), [firstGroup])
  const query = searchKey(search)
  const shown = query
    ? catalog.filter((entry) => matches(entry, query))
    : catalog
  const known = catalog.find((entry) => entry.emoji === value)

  function applyTyped() {
    const emoji = typed.trim()
    if (!isSingleEmoji(emoji)) {
      setTypedError('Scrivi una sola emoji')
      return
    }
    setTypedError(undefined)
    setTyped('')
    onChange(emoji)
  }

  function onTypedKey(event: KeyboardEvent) {
    // Enter here uses the emoji, it does not save the whole form
    if (event.key === 'Enter') {
      event.preventDefault()
      applyTyped()
    }
  }

  return (
    <fieldset
      aria-labelledby={titleId}
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-3"
    >
      <legend id={titleId} className="text-sm font-medium">
        Emoji
      </legend>
      <p className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-lg bg-slate-100 text-3xl"
        >
          {value || '?'}
        </span>
        <span className="text-sm text-slate-600">
          {value
            ? `Scelta: ${known ? known.name : value}`
            : 'Nessuna emoji scelta'}
        </span>
      </p>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <TextField
        label="Cerca"
        type="search"
        placeholder={SEARCH_EXAMPLES[firstGroup]}
        value={search}
        onChange={setSearch}
        // Enter while searching does not save the whole form
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault()
        }}
        autoComplete="off"
      />
      {shown.length > 0 ? (
        <RadioGrid
          label="Emoji disponibili"
          options={shown}
          value={value}
          getKey={(entry) => entry.emoji}
          getLabel={(entry) => entry.name}
          onChange={(entry) => onChange(entry.emoji)}
          columns={8}
          className="grid max-h-56 grid-cols-8 gap-1 overflow-y-auto rounded-lg p-1 ring-1 ring-slate-200"
          renderOption={(entry) => (
            <span aria-hidden="true">{entry.emoji}</span>
          )}
          optionClassName={(_, checked) =>
            `flex aspect-square min-h-9 items-center justify-center rounded-md text-2xl focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none ${
              checked
                ? 'bg-teal-100 ring-2 ring-teal-700'
                : 'hover:bg-slate-100'
            }`
          }
        />
      ) : (
        <p className="text-sm text-slate-600">
          Nessuna emoji con questo nome: puoi scriverla o incollarla qui sotto.
        </p>
      )}

      <div className="flex flex-wrap items-start gap-x-2">
        <div className="min-w-0 flex-[1_1_10rem]">
          <TextField
            label="Oppure scrivi o incolla un'emoji"
            hint="Su Windows: tasto Windows + punto"
            value={typed}
            onChange={setTyped}
            onKeyDown={onTypedKey}
            error={typedError}
            autoComplete="off"
          />
        </div>
        <Button
          variant="secondary"
          className="mt-6 shrink-0"
          onClick={applyTyped}
        >
          Usa
        </Button>
      </div>
    </fieldset>
  )
}
