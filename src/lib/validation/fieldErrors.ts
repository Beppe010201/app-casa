/** Minimal shape of a Zod error: enough to show one message per field. */
interface IssueList {
  issues: readonly { path: readonly PropertyKey[]; message: string }[]
}

/** First message for each top-level field, e.g. { password: 'Troppo corta' }. */
export function fieldErrors(error: IssueList): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '')
    result[field] ??= issue.message
  }
  return result
}
