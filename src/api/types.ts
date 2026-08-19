/**
 * Mirrors of the backend's shapes. Hand-written rather than generated: the API
 * publishes an OpenAPI document at /docs, but a code generator for six
 * endpoints is more machinery than it saves.
 *
 * Source of truth: apps/api/src/reports/ in the postgres_elastic repo.
 */

export type ReportParameterType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'string[]'
  | 'number[]'

export const PARAMETER_TYPES: ReportParameterType[] = [
  'string',
  'number',
  'boolean',
  'date',
  'string[]',
  'number[]',
]

export interface ReportParameter {
  name: string
  type: ReportParameterType
  required?: boolean
  default?: unknown
  description?: string
}

export interface Report {
  id: string
  name: string
  description: string
  query: Record<string, unknown>
  parameters: ReportParameter[]
  createdAt: string
  updatedAt: string
}

/** A document from a `hits` array: id + score flattened over _source. */
export interface Hit {
  id: string
  score: number | null
  [field: string]: unknown
}

/** The response from running a report or a preview. */
export interface RunResult {
  /** null for a preview -- nothing was saved, so there is no name. */
  report: string | null
  parameters: Record<string, unknown>
  tookMs: number
  timedOut: boolean
  /** True when `terminate_after` cut collection short: counts are approximate. */
  terminatedEarly: boolean
  total: number
  /** Absent when the query used `size: 0`. */
  hits?: Hit[]
  /** Absent when the query has no aggregations. */
  aggregations?: Record<string, unknown>
}

export interface CreateReportBody {
  name: string
  description?: string
  query: Record<string, unknown>
  parameters?: ReportParameter[]
}

export type UpdateReportBody = Omit<Partial<CreateReportBody>, 'name'>

export interface HealthResponse {
  status: string
  service: string
  postgres: string
}
