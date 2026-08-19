import { ApiError } from '../api/client'

/**
 * Server messages are shown verbatim, including the JSON path a guardrail
 * rejection carries:
 *
 *   Invalid report query at "aggs.by_category.terms.size":
 *   aggregation "size" may not exceed 1000
 *
 * That string is the most useful thing the backend produces here, and replacing
 * it with a friendly summary would throw away the only part that says what to
 * change.
 */
export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null

  const api = error instanceof ApiError ? error : null
  const messages = api
    ? api.messages
    : [error instanceof Error ? error.message : String(error)]

  const heading = api
    ? api.isNetwork
      ? 'API unreachable'
      : `${api.status}${api.label ? ` ${api.label}` : ''}`
    : 'Error'

  return (
    <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-sm">
      <div className="mb-1 font-semibold text-bad">{heading}</div>
      <ul className="space-y-1 font-mono text-[12px] leading-relaxed text-ink-100">
        {messages.map((message, i) => (
          <li key={i}>{message}</li>
        ))}
      </ul>
    </div>
  )
}
