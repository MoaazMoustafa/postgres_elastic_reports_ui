import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'
import { api, toQueryString } from './client'
import type {
  CreateReportBody,
  HealthResponse,
  Report,
  RunResult,
  UpdateReportBody,
} from './types'

const keys = {
  reports: ['reports'] as const,
  health: ['health'] as const,
}

export function useReports() {
  return useQuery({
    queryKey: keys.reports,
    queryFn: () => api.get<Report[]>('/reports'),
  })
}

export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: () => api.get<HealthResponse>('/health'),
    refetchInterval: 15_000,
    retry: false,
  })
}

/**
 * Running a *saved, unmodified* report. Deliberately the same endpoint an
 * external caller would hit, query string and all, so the sandbox exercises
 * `resolveParameters()` -- required-parameter checks, declared defaults and
 * unknown-parameter rejection -- rather than quietly bypassing it.
 */
export function useRunReport(): UseMutationResult<
  RunResult,
  Error,
  { name: string; params: Record<string, string> }
> {
  return useMutation({
    mutationFn: ({ name, params }) =>
      api.get<RunResult>(`/reports/${encodeURIComponent(name)}${toQueryString(params)}`),
  })
}

/**
 * Running an unsaved or edited query. `parameters` here is a JSON object of
 * already-typed values: the backend's `preview()` passes it straight to
 * substitution without coercing, because there is no stored declaration to
 * coerce against.
 */
export function usePreview(): UseMutationResult<
  RunResult,
  Error,
  { query: Record<string, unknown>; parameters: Record<string, unknown> }
> {
  return useMutation({
    mutationFn: (body) => api.post<RunResult>('/reports/preview', body),
  })
}

export function useSaveReport() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateReportBody) => api.post<Report>('/reports', body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.reports }),
  })
}

export function useUpdateReport() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ name, body }: { name: string; body: UpdateReportBody }) =>
      api.patch<Report>(`/reports/${encodeURIComponent(name)}`, body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.reports }),
  })
}

export function useDeleteReport() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.delete(`/reports/${encodeURIComponent(name)}`),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.reports }),
  })
}
