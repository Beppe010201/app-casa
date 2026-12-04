// HTTP helpers for Edge Functions, without Deno-specific code (tested with Vitest).

import { z } from 'zod'

/**
 * Parses ALLOWED_ORIGINS: comma-separated origins such as
 * "http://localhost:5173,https://*.example.pages.dev".
 * "https://*.<domain>" allows exactly one extra label (Cloudflare previews).
 */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

function matchesWildcard(origin: URL, pattern: string): boolean {
  const prefix = 'https://*.'
  if (
    !pattern.startsWith(prefix) ||
    origin.protocol !== 'https:' ||
    origin.port
  )
    return false
  const domain = pattern.slice(prefix.length).toLowerCase()
  const host = origin.hostname
  if (!host.endsWith(`.${domain}`)) return false
  const label = host.slice(0, -(domain.length + 1))
  return /^[a-z0-9-]+$/.test(label)
}

export function isAllowedOrigin(
  origin: string | null,
  allowed: readonly string[],
): boolean {
  if (!origin) return false
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  // An Origin header is scheme://host[:port] only
  if (url.origin !== origin) return false
  return allowed.some((pattern) =>
    pattern.includes('*') ? matchesWildcard(url, pattern) : pattern === origin,
  )
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, apikey, content-type, x-client-info',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

const keyDictionarySchema = z.record(z.string(), z.string().min(1))

/** Reads SUPABASE_SECRET_KEYS / SUPABASE_PUBLISHABLE_KEYS: a JSON object of named keys. */
export function parseKeyDictionary(
  raw: string | undefined,
): Record<string, string> | undefined {
  if (!raw) return undefined
  try {
    const result = keyDictionarySchema.safeParse(JSON.parse(raw))
    return result.success ? result.data : undefined
  } catch {
    return undefined
  }
}

/** Length-independent comparison, so timing does not reveal how much of a key matched. */
export function sameKey(a: string, b: string): boolean {
  const encoder = new TextEncoder()
  const left = encoder.encode(a)
  const right = encoder.encode(b)
  let difference = left.length ^ right.length
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    difference |= (left[i] ?? 0) ^ (right[i] ?? 0)
  }
  return difference === 0
}
