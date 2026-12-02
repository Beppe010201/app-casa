import { z } from './zod.ts'

// Pure validation, shared by the app (env.ts) and the build (vite.config.ts).
// Error messages must never include the values themselves.

/** Reads the "role" claim of a legacy JWT key; undefined if it is not a JWT. */
function legacyKeyRole(key: string): unknown {
  const payload = key.split('.')[1]
  if (!payload) return undefined
  try {
    const json = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
    const claims: unknown = JSON.parse(json)
    return z.object({ role: z.string() }).parse(claims).role
  } catch {
    return undefined
  }
}

export function isSecretKey(value: string): boolean {
  const key = value.trim()
  return key.startsWith('sb_secret_') || legacyKeyRole(key) === 'service_role'
}

function isProjectUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.pathname === '/' &&
      !url.username &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

const envSchema = z.object({
  VITE_SUPABASE_URL: z
    .string({ error: 'manca' })
    .trim()
    .min(1, { error: 'manca', abort: true })
    .refine(isProjectUrl, {
      error: 'deve avere la forma https://<project-ref>.supabase.co',
    }),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string({ error: 'manca' })
    .trim()
    .min(1, { error: 'manca', abort: true })
    .refine((key) => !isSecretKey(key), {
      error: 'contiene una chiave SEGRETA: usa quella pubblica',
      abort: true,
    })
    .refine(
      (key) => /^sb_publishable_.+/.test(key) || legacyKeyRole(key) === 'anon',
      { error: 'deve essere la chiave pubblica (sb_publishable_...)' },
    ),
})

export type Env = z.infer<typeof envSchema>

export class ConfigError extends Error {}

export function parseEnv(raw: unknown): Env {
  const result = envSchema.safeParse(raw)
  if (result.success) return result.data
  const details = result.error.issues
    .map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
    .join('\n')
  throw new ConfigError(`Configurazione non valida:\n${details}`)
}

/** Every VITE_ variable is published: none of them may hold a secret key. */
export function assertNoSecretKeys(raw: Record<string, string>): void {
  for (const [name, value] of Object.entries(raw)) {
    if (isSecretKey(value)) {
      throw new ConfigError(
        `${name} contiene una chiave SEGRETA: rimuovila subito.`,
      )
    }
  }
}
