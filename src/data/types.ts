// The app's own data types: plain objects, independent of the backend.
// Repositories in src/data/ convert backend rows into these.

import type { Timing } from '@/lib/recurrence/expand.ts'
import type { ListTemplatePayload } from '@/lib/shopping/templatePayload.ts'

export interface AuthUser {
  id: string
  email: string
}

export type Role = 'owner' | 'member'

export interface Profile {
  userId: string
  /** Null until the person chooses it at first sign-in. */
  displayName: string | null
  timezone: string
}

export interface Household {
  id: string
  name: string
}

export interface Member {
  userId: string
  role: Role
  displayName: string | null
}

export interface HouseholdWithMembers {
  household: Household
  members: Member[]
}

export interface OpenInvite {
  id: string
  expiresAt: Date
}

/** Only right after creation: the plain code is never readable again. */
export interface NewInvite extends OpenInvite {
  code: string
}

// ---------------------------------------------------------------------------
// Shopping list (Fase 2). Timestamps are ISO strings in UTC ("…T…Z"), the
// same text whether they come from a query or from a realtime event, so they
// can be compared as text.
// ---------------------------------------------------------------------------

export interface ShoppingCategory {
  id: string
  name: string
  /** One emoji. */
  icon: string
  /** "#rrggbb", from the palette. */
  color: string
  position: number
  updatedAt: string
}

export type ListKind = 'shopping' | 'checklist' | 'generic'

export interface ShoppingList {
  id: string
  name: string
  kind: ListKind
  templateId: string | null
  archived: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export interface ListItem {
  id: string
  listId: string
  name: string
  quantity: number | null
  unit: string | null
  categoryId: string | null
  /** Catalog product, set by the database. */
  productId: string | null
  note: string | null
  checked: boolean
  checkedBy: string | null
  checkedAt: string | null
  position: number
  createdAt: string
  updatedAt: string
}

/** Catalog of products already used: the source of suggestions. */
export interface Product {
  id: string
  name: string
  categoryId: string | null
  defaultQuantity: number | null
  defaultUnit: string | null
  useCount: number
  lastUsedAt: string | null
  updatedAt: string
}

export interface ListTemplate {
  id: string
  name: string
  description: string | null
  /** Null when the saved content cannot be read (newer version or damaged). */
  content: ListTemplatePayload | null
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Calendars (Fase 3). Same conventions as the shopping list.
// ---------------------------------------------------------------------------

export type CalendarVisibility = 'shared' | 'private'

/** 'waste': the household's waste collection calendar (one, always shared). */
export type CalendarKind = 'standard' | 'waste'

export interface Calendar {
  id: string
  name: string
  /** One emoji. */
  icon: string
  /** "#rrggbb", from the palette. */
  color: string
  position: number
  visibility: CalendarVisibility
  /** Chosen by the database only. */
  kind: CalendarKind
  /** Private calendars only: the only person who sees it. */
  ownerId: string | null
  /** "Eventi da spuntare": occurrences show a "done" box. */
  trackDone: boolean
  updatedAt: string
}

export type { Timing }

export interface CalendarEvent {
  id: string
  calendarId: string
  title: string
  description: string | null
  /** "#rrggbb" of this event only; null = the color of its calendar. */
  color: string | null
  /** Start and end: days (all-day) or instants (timed). */
  timing: Timing
  /** Repetition rule (src/lib/recurrence/rule.ts); null = once. */
  rrule: string | null
  /** Chosen dates ('YYYY-MM-DD', in order); null = none. */
  rdates: string[] | null
  /**
   * Waste calendar only: the type collected. Title and color are copied from
   * the type by the database.
   */
  wasteTypeId: string | null
  createdAt: string
  updatedAt: string
}

export type EventException =
  | {
      id: string
      eventId: string
      /** Original day of the occurrence ('YYYY-MM-DD'). */
      occurrenceKey: string
      action: 'cancelled'
      updatedAt: string
    }
  | {
      id: string
      eventId: string
      occurrenceKey: string
      action: 'moved'
      /** New start and end of the occurrence. */
      timing: Timing
      updatedAt: string
    }

export interface OccurrenceStatus {
  id: string
  eventId: string
  occurrenceKey: string
  done: boolean
  doneBy: string | null
  doneAt: string | null
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Waste collection (Fase 4)
// ---------------------------------------------------------------------------

export interface WasteType {
  id: string
  name: string
  /** One emoji. */
  icon: string
  /** "#rrggbb", from the palette. */
  color: string
  /** What goes in it, how to put it out; null = none. */
  instructions: string | null
  position: number
  updatedAt: string
}

export interface RedeemInviteInput {
  code: string
  displayName: string
  email: string
  password: string
}
