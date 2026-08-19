/**
 * The whole HTTP surface. Everything goes through `/api`, which the Vite dev
 * server proxies to the backend -- see the comment in vite.config.ts.
 */

const BASE = '/api'

/**
 * Nest's error body. `message` is a plain string for exceptions the code throws
 * itself (`BadRequestException('Missing required parameter "min"')`) but an
 * array of strings when the global ValidationPipe rejects a DTO, since it
 * reports every failed constraint. Both forms have to be handled.
 */
interface NestErrorBody {
  statusCode?: number
  message?: string | string[]
  error?: string
}

export class ApiError extends Error {
  readonly status: number
  /** Every message the server sent, already flattened. */
  readonly messages: string[]
  /** Nest's short label: "Bad Request", "Conflict", ... */
  readonly label?: string

  constructor(status: number, messages: string[], label?: string) {
    super(messages[0] ?? `Request failed with ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.messages = messages
    this.label = label
  }

  /**
   * True when the request never reached the API. Distinguished from a 4xx so
   * the UI can say "the backend is down" instead of blaming the query.
   */
  get isNetwork(): boolean {
    return this.status === 0 || this.status === UNREACHABLE_VIA_PROXY
  }
}

/**
 * The dev-server proxy answers with 502 when it cannot reach the backend, so a
 * stopped API never reaches `fetch`'s error path -- the browser gets a perfectly
 * ordinary HTTP response. Distinguished from a real 502 by the absence of a
 * Nest error body, which every response the API itself produces carries.
 */
const UNREACHABLE_VIA_PROXY = 502

function flatten(body: unknown, status: number): ApiError {
  if (body && typeof body === 'object') {
    const { message, error } = body as NestErrorBody
    const messages =
      typeof message === 'string'
        ? [message]
        : Array.isArray(message)
          ? message
          : []
    if (messages.length > 0) return new ApiError(status, messages, error)
    if (typeof error === 'string') return new ApiError(status, [error], error)
  }
  if (status === UNREACHABLE_VIA_PROXY) {
    return new ApiError(status, [
      'Could not reach the API. The dev server proxied the request and got no answer —',
      'check that the backend is running: docker compose ps',
    ])
  }
  return new ApiError(status, [`Request failed with ${status}`])
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch (cause) {
    // fetch only rejects for transport failures -- DNS, connection refused, a
    // dead dev-server proxy. An HTTP error status resolves normally.
    throw new ApiError(0, [
      'Could not reach the API. Is the backend running on :3000?',
      cause instanceof Error ? cause.message : String(cause),
    ])
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  const parsed: unknown = text ? safeJson(text) : undefined

  if (!response.ok) throw flatten(parsed ?? text, response.status)
  return parsed as T
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path: string) => request<void>(path, { method: 'DELETE' }),
}

/**
 * Builds the query string for `GET /reports/:name`.
 *
 * Values are stringified rather than typed, because that endpoint is reached
 * over a URL: everything arrives as text and the server's `coerce()` turns it
 * back into the declared type. Sending anything else here would be lying about
 * what a real HTTP caller can do.
 */
export function toQueryString(params: Record<string, string>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== '') search.set(key, value)
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}
