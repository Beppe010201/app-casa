// Shared pieces of the template contents (templates.payload).

/** The kinds of template (templates.target_type). */
export type TemplateKind = 'list' | 'event' | 'calendar'

export type TemplateReadResult<T> =
  | { ok: true; payload: T }
  | { ok: false; error: 'unsupported_version' | 'invalid_content' }

/** No two fields with the same key. */
export function uniqueFieldKeys(fields: readonly { key: string }[]): boolean {
  return new Set(fields.map((field) => field.key)).size === fields.length
}
