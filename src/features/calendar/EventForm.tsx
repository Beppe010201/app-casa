import { useId, type ReactNode } from 'react'
import { ColorPicker } from '@/components/ColorPicker.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { Calendar } from '@/data/types.ts'
import {
  describeRRule,
  monthlyChoices,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from '@/lib/recurrence/describe.ts'
import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import {
  parseEventForm,
  type EventFormState,
} from '@/lib/validation/eventForms.ts'
import { changeField } from './eventFormState.ts'

interface EventFormProps {
  form: EventFormState
  onChange: (form: EventFormState) => void
  errors: Record<string, string>
  calendars: readonly Calendar[]
  /** Hide the repetition (editing only one occurrence). */
  hideRepeat?: boolean
}

const FREQUENCIES: { value: EventFormState['frequency']; label: string }[] = [
  { value: 'none', label: 'Mai' },
  { value: 'daily', label: 'Ogni giorno' },
  { value: 'weekly', label: 'Ogni settimana' },
  { value: 'monthly', label: 'Ogni mese' },
  { value: 'yearly', label: 'Ogni anno' },
]

const INTERVAL_LABEL: Record<string, string> = {
  daily: 'Ogni quanti giorni',
  weekly: 'Ogni quante settimane',
  monthly: 'Ogni quanti mesi',
  yearly: 'Ogni quanti anni',
}

const selectClass =
  'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base'

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">{children}</div>
  )
}

/** The fields of an event; checking and saving are done by the page. */
export function EventForm({
  form,
  onChange,
  errors,
  calendars,
  hideRepeat = false,
}: EventFormProps) {
  const ids = {
    calendar: useId(),
    allDay: useId(),
    frequency: useId(),
    weekdays: useId(),
    weekdaysError: useId(),
    monthly: useId(),
    endKind: useId(),
    description: useId(),
    descriptionError: useId(),
    calendarError: useId(),
  }
  const set = <K extends keyof EventFormState>(
    field: K,
    value: EventFormState[K],
  ) => onChange(changeField(form, field, value))

  // Live description of the repetition, e.g. "Ogni 2 settimane, lun e gio"
  const parsed = form.frequency !== 'none' ? parseEventForm(form) : null
  const summary =
    parsed?.success && parsed.data.rrule
      ? describeRRule(parsed.data.rrule, form.startDate)
      : null

  return (
    <div className="flex flex-col gap-4">
      <TextField
        label="Titolo"
        value={form.title}
        onChange={(value) => set('title', value)}
        error={errors.title}
        autoComplete="off"
      />

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.calendar} className="text-sm font-medium">
          Calendario
        </label>
        <select
          id={ids.calendar}
          value={form.calendarId}
          onChange={(event) => set('calendarId', event.target.value)}
          aria-describedby={errors.calendarId ? ids.calendarError : undefined}
          className={selectClass}
        >
          {sortCategories(calendars).map((calendar) => (
            <option key={calendar.id} value={calendar.id}>
              {`${calendar.icon} ${calendar.name}`}
            </option>
          ))}
        </select>
        <FieldError id={ids.calendarError} message={errors.calendarId} />
      </div>

      <ColorPicker
        value={form.color}
        onChange={(color) => set('color', color)}
        error={errors.color}
        inherit={
          calendars.find((calendar) => calendar.id === form.calendarId)
            ?.color ?? ''
        }
      />

      <label
        htmlFor={ids.allDay}
        className="flex min-h-11 cursor-pointer items-center gap-3 self-start rounded-lg px-1"
      >
        <input
          id={ids.allDay}
          type="checkbox"
          checked={form.allDay}
          onChange={(event) => set('allDay', event.target.checked)}
          className="size-5 shrink-0 accent-teal-700"
        />
        Tutto il giorno
      </label>

      <Row>
        <div className="min-w-0 flex-[1_1_10rem]">
          <TextField
            label="Inizio"
            type="date"
            value={form.startDate}
            onChange={(value) => set('startDate', value)}
            error={errors.startDate}
          />
        </div>
        {!form.allDay && (
          <div className="min-w-0 flex-[1_1_7rem]">
            <TextField
              label="Ora di inizio"
              type="time"
              value={form.startTime}
              onChange={(value) => set('startTime', value)}
              error={errors.startTime}
            />
          </div>
        )}
      </Row>
      <Row>
        <div className="min-w-0 flex-[1_1_10rem]">
          <TextField
            label="Fine"
            type="date"
            value={form.endDate}
            onChange={(value) => set('endDate', value)}
            error={errors.endDate}
          />
        </div>
        {!form.allDay && (
          <div className="min-w-0 flex-[1_1_7rem]">
            <TextField
              label="Ora di fine"
              type="time"
              value={form.endTime}
              onChange={(value) => set('endTime', value)}
              error={errors.endTime}
            />
          </div>
        )}
      </Row>

      {!hideRepeat && (
        <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg p-3 ring-1 ring-slate-200">
          <legend className="px-1 text-sm font-medium">Ripetizione</legend>
          <Row>
            <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-1">
              <label htmlFor={ids.frequency} className="text-sm font-medium">
                Si ripete
              </label>
              <select
                id={ids.frequency}
                value={form.frequency}
                onChange={(event) =>
                  set(
                    'frequency',
                    event.target.value as EventFormState['frequency'],
                  )
                }
                className={selectClass}
              >
                {FREQUENCIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {form.frequency !== 'none' && (
              <div className="min-w-0 flex-[1_1_7rem]">
                <TextField
                  label={INTERVAL_LABEL[form.frequency] ?? ''}
                  inputMode="numeric"
                  value={form.interval}
                  onChange={(value) => set('interval', value)}
                  error={errors.interval}
                  autoComplete="off"
                />
              </div>
            )}
          </Row>

          {form.frequency === 'weekly' && (
            <fieldset
              aria-describedby={errors.weekdays ? ids.weekdaysError : undefined}
              className="flex flex-col gap-1"
            >
              <legend className="text-sm font-medium">Nei giorni</legend>
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_SHORT.map((name, index) => {
                  const checked = form.weekdays.includes(index)
                  return (
                    <label
                      key={name}
                      className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-2 text-sm ring-1 has-focus-visible:ring-2 has-focus-visible:ring-teal-600 ${
                        checked
                          ? 'bg-teal-700 font-medium text-white ring-teal-700'
                          : 'bg-white ring-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        aria-label={WEEKDAY_LONG[index]}
                        onChange={(event) =>
                          set(
                            'weekdays',
                            event.target.checked
                              ? [...form.weekdays, index]
                              : form.weekdays.filter((d) => d !== index),
                          )
                        }
                      />
                      <span aria-hidden="true">{name}</span>
                    </label>
                  )
                })}
              </div>
              <FieldError id={ids.weekdaysError} message={errors.weekdays} />
            </fieldset>
          )}

          {form.frequency === 'monthly' && isLocalDate(form.startDate) && (
            <div className="flex flex-col gap-1">
              <label htmlFor={ids.monthly} className="text-sm font-medium">
                Quale giorno del mese
              </label>
              <select
                id={ids.monthly}
                value={form.monthlyMode}
                onChange={(event) =>
                  set(
                    'monthlyMode',
                    event.target.value as EventFormState['monthlyMode'],
                  )
                }
                className={selectClass}
              >
                {monthlyChoices(form.startDate).map((choice) => (
                  <option key={choice.mode} value={choice.mode}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.frequency !== 'none' && (
            <Row>
              <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-1">
                <label htmlFor={ids.endKind} className="text-sm font-medium">
                  Fino a
                </label>
                <select
                  id={ids.endKind}
                  value={form.endKind}
                  onChange={(event) =>
                    set(
                      'endKind',
                      event.target.value as EventFormState['endKind'],
                    )
                  }
                  className={selectClass}
                >
                  <option value="never">Sempre</option>
                  <option value="until">Un giorno preciso</option>
                  <option value="count">Un numero di volte</option>
                </select>
              </div>
              {form.endKind === 'until' && (
                <div className="min-w-0 flex-[1_1_10rem]">
                  <TextField
                    label="Ultimo giorno"
                    type="date"
                    value={form.until}
                    onChange={(value) => set('until', value)}
                    error={errors.until}
                  />
                </div>
              )}
              {form.endKind === 'count' && (
                <div className="min-w-0 flex-[1_1_7rem]">
                  <TextField
                    label="Quante volte"
                    inputMode="numeric"
                    value={form.count}
                    onChange={(value) => set('count', value)}
                    error={errors.count}
                    autoComplete="off"
                  />
                </div>
              )}
            </Row>
          )}

          {summary && (
            <p role="status" className="text-sm text-slate-700">
              {summary}
            </p>
          )}
        </fieldset>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.description} className="text-sm font-medium">
          Descrizione
        </label>
        <textarea
          id={ids.description}
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
          rows={3}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={
            errors.description ? ids.descriptionError : undefined
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
        <FieldError id={ids.descriptionError} message={errors.description} />
      </div>
    </div>
  )
}
