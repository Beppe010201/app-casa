import { z } from '@/lib/zod.ts'
import { getEnv } from '@/lib/env.ts'

export type BackendHealth = 'ok' | 'rejected' | 'unreachable'

const TIMEOUT_MS = 10_000

const healthResponseSchema = z.object({ version: z.string() })

/** Asks the backend whether it is up and accepts our public key. */
async function check(signal: AbortSignal): Promise<BackendHealth> {
  const env = getEnv()
  try {
    const response = await fetch(
      new URL('/auth/v1/health', env.VITE_SUPABASE_URL),
      {
        headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      },
    )
    if (response.status === 401 || response.status === 403) return 'rejected'
    if (!response.ok) return 'unreachable'
    const body: unknown = await response.json()
    return healthResponseSchema.safeParse(body).success ? 'ok' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}

export const healthRepo = { check }
