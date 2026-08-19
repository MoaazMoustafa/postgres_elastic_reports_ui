import type { Diagnostic } from '@codemirror/lint'
import { parseWithPositions, type JsonNode } from './json-positions'

/**
 * A client-side mirror of the backend's query guardrails.
 *
 * THESE CHECKS ARE UX, NOT SECURITY.
 *
 * The authority is `validateReportQuery()` in
 * apps/api/src/reports/report-query.validator.ts, which the server runs when a
 * report is saved *and* again immediately before every execution -- including
 * for rows written straight into Postgres. That second call is the one that
 * cannot be bypassed, and nothing here weakens or replaces it.
 *
 * This copy exists only to shorten the feedback loop: an editor marker on the
 * offending line beats a round trip. If the two drift apart, the cost is a
 * confusing error message, never a hole. Where a rule is awkward to reproduce
 * faithfully it is simply left out, and the server catches it.
 */

/** Kept identical to LIMITS in report-query.validator.ts. */
export const LIMITS = {
  maxSize: 1000,
  maxAggSize: 1000,
  maxAggregations: 50,
  maxDepth: 10,
  maxBytes: 32 * 1024,
}

const FORBIDDEN_KEYS: Record<string, string> = {
  script: 'inline scripts are not allowed',
  script_fields: 'inline scripts are not allowed',
  script_score: 'inline scripts are not allowed',
  scripted_metric: 'inline scripts are not allowed',
  runtime_mappings: 'runtime mappings can execute scripts',
  index: 'the index is chosen by the server and cannot be set by a report',
  indices: 'the index is chosen by the server and cannot be set by a report',
}

const SIZED_AGGREGATIONS = new Set([
  'terms',
  'significant_terms',
  'rare_terms',
  'multi_terms',
  'histogram',
  'date_histogram',
  'top_hits',
  'composite',
])

export function queryByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

/**
 * Walks the parsed-with-positions tree and returns editor diagnostics.
 * Returns [] for unparseable text -- CodeMirror's JSON linter reports that.
 */
export function guardrailDiagnostics(text: string): Diagnostic[] {
  const root = parseWithPositions(text)
  if (!root) return []

  const found: Diagnostic[] = []

  if (!root.props) {
    return [
      {
        from: root.from,
        to: root.to,
        severity: 'error',
        message: 'A report query must be a JSON object.',
      },
    ]
  }

  const bytes = queryByteLength(text)
  if (bytes > LIMITS.maxBytes) {
    found.push({
      from: root.from,
      to: Math.min(root.from + 1, root.to),
      severity: 'error',
      message: `Query is ${bytes} bytes, over the ${LIMITS.maxBytes} byte limit.`,
    })
  }

  const topSize = root.props.find((p) => p.name === 'size')
  if (topSize) checkSize(topSize.node, LIMITS.maxSize, '"size"', found)

  let aggregationCount = 0

  const walk = (node: JsonNode, depth: number): void => {
    if (depth > LIMITS.maxDepth) {
      found.push({
        from: node.from,
        to: node.to,
        severity: 'error',
        message: `Nested deeper than ${LIMITS.maxDepth} levels.`,
      })
      return
    }

    if (node.items) {
      for (const item of node.items) walk(item, depth + 1)
      return
    }
    if (!node.props) return

    for (const prop of node.props) {
      const forbidden = FORBIDDEN_KEYS[prop.name]
      if (forbidden) {
        found.push({
          from: prop.keyFrom,
          to: prop.node.to,
          severity: 'error',
          message: `"${prop.name}" is not permitted — ${forbidden}.`,
        })
      }

      // `aggs` maps user-chosen bucket names to definitions, so the level below
      // is names and the level below that is aggregation types.
      if (prop.name === 'aggs' || prop.name === 'aggregations') {
        for (const agg of prop.node.props ?? []) {
          aggregationCount++
          if (aggregationCount === LIMITS.maxAggregations + 1) {
            found.push({
              from: agg.keyFrom,
              to: agg.keyTo,
              severity: 'error',
              message: `More than ${LIMITS.maxAggregations} aggregations in one report.`,
            })
          }
          for (const typed of agg.node.props ?? []) {
            if (!SIZED_AGGREGATIONS.has(typed.name)) continue
            const size = typed.node.props?.find((p) => p.name === 'size')
            if (size) {
              checkSize(size.node, LIMITS.maxAggSize, 'Aggregation "size"', found)
            }
          }
        }
      }

      walk(prop.node, depth + 1)
    }
  }

  walk(root, 0)
  return found
}

function checkSize(
  node: JsonNode,
  max: number,
  label: string,
  out: Diagnostic[],
): void {
  const { value } = node
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    out.push({
      from: node.from,
      to: node.to,
      severity: 'error',
      message: `${label} must be a non-negative integer.`,
    })
    return
  }
  if (value > max) {
    out.push({
      from: node.from,
      to: node.to,
      severity: 'error',
      message: `${label} may not exceed ${max}.`,
    })
  }
}

/** Every distinct {{placeholder}} used in a query string, in source order. */
export function collectPlaceholders(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g)) {
      found.add(match[1])
    }
    return found
  }
  if (value === null || typeof value !== 'object') return found
  // Keys are not scanned: the server never substitutes into a key, so a
  // placeholder there would silently never be replaced.
  for (const child of Object.values(value)) collectPlaceholders(child, found)
  return found
}
