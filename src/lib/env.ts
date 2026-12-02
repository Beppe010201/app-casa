import { parseEnv, type Env } from './envSchema.ts'

let cached: Env | undefined

/** Validated configuration. Throws ConfigError if something is missing. */
export function getEnv(): Env {
  cached ??= parseEnv(import.meta.env)
  return cached
}
