// Test-only stand-in for the Supabase query builder (like an I/O simulator for a PLC).
// It records every chained call, e.g. from('profiles').select('…').eq('user_id', id),
// and answers with whatever the test decides. Never imported by app code.

export interface QueryStep {
  method: string
  args: unknown[]
}

export interface QueryCall {
  table: string
  steps: QueryStep[]
}

export interface QueryResult {
  data: unknown
  error: { code?: string; message?: string } | null
}

const CHAIN_METHODS = [
  'select',
  'insert',
  'update',
  'delete',
  'eq',
  'in',
  'is',
  'gt',
  'order',
  'single',
  'maybeSingle',
] as const

/** Returns `from` for the fake client and the list of recorded calls. */
export function fakeQueries(answer: (call: QueryCall) => QueryResult) {
  const calls: QueryCall[] = []

  function from(table: string) {
    const call: QueryCall = { table, steps: [] }
    calls.push(call)
    const builder: Record<string, unknown> = {}
    for (const method of CHAIN_METHODS) {
      builder[method] = (...args: unknown[]) => {
        call.steps.push({ method, args })
        return builder
      }
    }
    // Awaiting the chain runs the query, as with the real client
    builder.then = (
      resolve: (value: QueryResult) => unknown,
      reject: (reason: unknown) => unknown,
    ) =>
      Promise.resolve()
        .then(() => answer(call))
        .then(resolve, reject)
    return builder
  }

  return { from, calls }
}

/** Arguments of the first step with this name, if any. */
export function stepArgs(
  call: QueryCall,
  method: string,
): unknown[] | undefined {
  return call.steps.find((step) => step.method === method)?.args
}

/** True if the call filters `column` with `method` (e.g. 'eq', 'is'). */
export function hasFilter(
  call: QueryCall,
  method: string,
  column: string,
): boolean {
  return call.steps.some(
    (step) => step.method === method && step.args[0] === column,
  )
}

export const ok = (data: unknown): QueryResult => ({ data, error: null })
export const fail = (code: string, message = ''): QueryResult => ({
  data: null,
  error: { code, message },
})
