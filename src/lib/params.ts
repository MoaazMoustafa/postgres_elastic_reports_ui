import type { ReportParameter, ReportParameterType } from '../api/types'

/**
 * Client-side typing for the *preview* path only.
 *
 * `POST /reports/preview` takes `parameters` as a JSON object and passes the
 * values straight to substitution -- there is no stored declaration for the
 * server to coerce against, so an unsaved query gets whatever types we send.
 * The saved-report path is the opposite: values travel as query-string text and
 * the server's `coerce()` types them, which is why nothing here touches it.
 *
 * The rules below mirror `coerce()` in
 * apps/api/src/reports/report-parameters.ts so that previewing a query and
 * running it once saved behave the same way.
 */

export interface ParamError {
  name: string
  message: string
}

export interface ResolveResult {
  values: Record<string, unknown>
  errors: ParamError[]
}

const DATE_MATH = /^now([+-]\d+[yMwdhms])?(\/[yMwdhms])?$/

function coerce(
  raw: string,
  type: ReportParameterType,
  name: string,
): { value: unknown } | { error: ParamError } {
  const bad = (expected: string): { error: ParamError } => ({
    error: { name, message: `Expects ${expected}, received "${raw}"` },
  })

  switch (type) {
    case 'string':
      return { value: raw }

    case 'number': {
      const parsed = Number(raw)
      if (raw.trim() === '' || !Number.isFinite(parsed)) return bad('a number')
      return { value: parsed }
    }

    case 'boolean':
      if (raw === 'true') return { value: true }
      if (raw === 'false') return { value: false }
      return bad('"true" or "false"')

    case 'date':
      // Left as a string on purpose: Elasticsearch parses ISO-8601 itself and
      // also understands date math like "now-7d", which a Date would destroy.
      if (Number.isNaN(Date.parse(raw)) && !DATE_MATH.test(raw)) {
        return bad('an ISO-8601 date or date math such as "now-7d"')
      }
      return { value: raw }

    case 'string[]':
      return { value: splitList(raw) }

    case 'number[]': {
      const parts = splitList(raw)
      const numbers = parts.map(Number)
      if (numbers.some((n) => !Number.isFinite(n))) {
        return bad('a comma-separated list of numbers')
      }
      return { value: numbers }
    }
  }
}

function splitList(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

/**
 * Turns the parameter inputs into typed values for a preview run, applying
 * declared defaults and reporting the same failures the server would report for
 * a saved report.
 */
export function resolveForPreview(
  declared: ReportParameter[],
  supplied: Record<string, string>,
): ResolveResult {
  const values: Record<string, unknown> = {}
  const errors: ParamError[] = []

  for (const param of declared) {
    const raw = supplied[param.name]

    if (raw === undefined || raw === '') {
      if (param.required) {
        errors.push({
          name: param.name,
          message: `Missing required parameter "${param.name}" (${param.type})`,
        })
      } else if (param.default !== undefined) {
        values[param.name] = param.default
      }
      continue
    }

    const result = coerce(raw, param.type, param.name)
    if ('error' in result) errors.push(result.error)
    else values[param.name] = result.value
  }

  return { values, errors }
}

/** Renders a declared default for display in an input placeholder. */
export function defaultAsText(value: unknown): string {
  if (value === undefined) return ''
  if (Array.isArray(value)) return value.join(',')
  if (typeof value === 'object' && value !== null) return JSON.stringify(value)
  return String(value)
}
