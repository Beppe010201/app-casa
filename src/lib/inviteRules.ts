// Single source of the rules shared with the redeem-invite Edge Function,
// so the app and the function can never disagree (e.g. minimum password length).
export * from '../../supabase/functions/_shared/inviteRules.ts'
