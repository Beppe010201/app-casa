// redeem-invite: creates the account of the person who received an invite code.
//
// Thin Deno wrapper: the logic is in ../_shared/redeemInvite.ts (tested with Vitest).
// NEVER log the request body, headers, password, code, email or name, not even on errors:
// only the fixed events of RedeemLogEvent go to the logs.
//
// Settings (Supabase → Edge Functions → Secrets):
//   ALLOWED_ORIGINS  comma-separated app origins, e.g. http://localhost:5173
// Provided by Supabase: SUPABASE_URL, SUPABASE_SECRET_KEYS, SUPABASE_PUBLISHABLE_KEYS.

import { createClient } from '@supabase/supabase-js'
import {
  corsHeaders,
  isAllowedOrigin,
  parseAllowedOrigins,
  parseKeyDictionary,
  sameKey,
} from '../_shared/http.ts'
import {
  SafeError,
  errorKind,
  redeemInvite,
  type CreateUserResult,
  type RedeemDeps,
  type RedeemLogEvent,
} from '../_shared/redeemInvite.ts'

const MAX_BODY_BYTES = 4096

function log(
  event: RedeemLogEvent | 'rejected' | 'config_missing' | 'unexpected',
  errorCode?: string,
) {
  console.log(JSON.stringify({ fn: 'redeem-invite', event, errorCode }))
}

function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

function makeDeps(supabaseUrl: string, secretKey: string): RedeemDeps {
  const admin = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  return {
    async isInviteValid(code) {
      const { data, error } = await admin.rpc('invite_is_valid', {
        p_code: code,
      })
      if (error) throw new SafeError(`rpc_${error.code}`)
      return data === true
    },

    async createUser(email, password, displayName): Promise<CreateUserResult> {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      })
      if (error) {
        if (
          error.code === 'email_exists' ||
          error.code === 'user_already_exists'
        ) {
          return { ok: false, reason: 'email_taken' }
        }
        if (error.code === 'weak_password')
          return { ok: false, reason: 'weak_password' }
        return {
          ok: false,
          reason: 'failed',
          errorCode: error.code ?? `status_${error.status}`,
        }
      }
      return { ok: true, userId: data.user.id }
    },

    async redeemInvite(code, userId) {
      const { error } = await admin.rpc('redeem_invite', {
        p_code: code,
        p_user_id: userId,
      })
      if (!error) return true
      if (error.message === 'invalid_invite') return false
      throw new SafeError(`rpc_${error.code}`)
    },

    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId)
      if (error) throw new SafeError(`auth_${error.code ?? error.status}`)
    },

    log,
  }
}

Deno.serve(async (request) => {
  try {
    const origin = request.headers.get('Origin')
    const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'))
    if (!isAllowedOrigin(origin, allowedOrigins) || !origin) {
      log('rejected', 'origin')
      return json(403, { ok: false, error: 'invalid_request' })
    }
    const cors = corsHeaders(origin)

    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST') {
      log('rejected', 'method')
      return json(405, { ok: false, error: 'invalid_request' }, cors)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const secretKey = parseKeyDictionary(
      Deno.env.get('SUPABASE_SECRET_KEYS'),
    )?.['default']
    const publishableKeys = Object.values(
      parseKeyDictionary(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) ?? {},
    )
    if (!supabaseUrl || !secretKey || publishableKeys.length === 0) {
      log('config_missing')
      return json(500, { ok: false, error: 'server_error' }, cors)
    }

    // Same public key the app uses: not a secret, but it keeps random callers out
    const apiKey = request.headers.get('apikey') ?? ''
    if (!publishableKeys.some((key) => sameKey(key, apiKey))) {
      log('rejected', 'apikey')
      return json(401, { ok: false, error: 'invalid_request' }, cors)
    }

    const length = Number(request.headers.get('Content-Length') ?? 'NaN')
    if (!Number.isInteger(length) || length <= 0 || length > MAX_BODY_BYTES) {
      log('rejected', 'body_size')
      return json(413, { ok: false, error: 'invalid_request' }, cors)
    }

    let input: unknown
    try {
      const text = await request.text()
      if (text.length > MAX_BODY_BYTES) throw new Error('too_large')
      input = JSON.parse(text)
    } catch {
      log('invalid_request')
      return json(400, { ok: false, error: 'invalid_request' }, cors)
    }

    const result = await redeemInvite(input, makeDeps(supabaseUrl, secretKey))
    return json(result.status, result.body, cors)
  } catch (error) {
    // Class name only: an error message could contain request data
    log('unexpected', errorKind(error))
    return json(500, { ok: false, error: 'server_error' })
  }
})
