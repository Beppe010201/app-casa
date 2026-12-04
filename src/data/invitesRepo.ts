import { fromDatabaseError } from './errors.ts'
import { newInviteRowsSchema, openInviteRowSchema, parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { NewInvite, OpenInvite } from './types.ts'

/**
 * Creates an invite for the signed-in owner's house (the open one is revoked).
 * The plain code is returned only here, once.
 */
async function create(): Promise<NewInvite> {
  const { data, error } = await getSupabase().rpc('create_invite')
  if (error) throw fromDatabaseError(error)
  return parseRow(newInviteRowsSchema, data)
}

/** The open, unexpired invite of the owner's house, if any (without the code). */
async function getOpen(): Promise<OpenInvite | null> {
  const { data, error } = await getSupabase()
    .from('household_invites')
    // Explicit columns: code_hash is not readable
    .select('id, expires_at')
    .is('used_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  return data === null ? null : parseRow(openInviteRowSchema, data)
}

async function revoke(id: string): Promise<void> {
  const { error } = await getSupabase().rpc('revoke_invite', {
    p_invite_id: id,
  })
  if (error) throw fromDatabaseError(error)
}

export const invitesRepo = { create, getOpen, revoke }
