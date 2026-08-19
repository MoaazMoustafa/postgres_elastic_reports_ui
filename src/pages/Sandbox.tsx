import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  useDeleteReport,
  usePreview,
  useReports,
  useRunReport,
  useSaveReport,
  useUpdateReport,
} from '../api/reports'
import type { Report, ReportParameter, RunResult } from '../api/types'
import { collectPlaceholders, LIMITS, queryByteLength } from '../lib/guardrails'
import { resolveForPreview } from '../lib/params'
import { formatBytes } from '../lib/format'
import { ErrorBanner } from '../components/ErrorBanner'
import { ParameterEditor } from '../components/ParameterEditor'
import { ParameterPanel } from '../components/ParameterPanel'
import { QueryEditor } from '../components/QueryEditor'
import { ResultsPanel } from '../components/ResultsPanel'

const BLANK_QUERY = `{
  "size": 5,
  "query": {
    "match_all": {}
  }
}`

export function Sandbox() {
  const { name: routeName } = useParams<{ name: string }>()
  const navigate = useNavigate()
  const { data: reports } = useReports()

  const report = useMemo(
    () => reports?.find((candidate) => candidate.name === routeName) ?? null,
    [reports, routeName],
  )

  const [text, setText] = useState(BLANK_QUERY)
  const [description, setDescription] = useState('')
  const [parameters, setParameters] = useState<ReportParameter[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [baseline, setBaseline] = useState(BLANK_QUERY)
  const [saveAsName, setSaveAsName] = useState<string | null>(null)
  const [showDeclarations, setShowDeclarations] = useState(false)
  const [result, setResult] = useState<RunResult | null>(null)
  const [via, setVia] = useState<'run' | 'preview' | null>(null)
  // Errors are held here rather than read off the mutations. Two reasons: a
  // failure has to survive until the next attempt but disappear the moment the
  // query is edited, and `mutateAsync` rejections need catching somewhere or
  // they surface as unhandled promise rejections.
  const [error, setError] = useState<unknown>(null)

  // Which report the editor is currently seeded from. A background refetch of
  // /reports hands back fresh object identities for unchanged rows, so without
  // this guard the effect below would re-seed on every refetch and throw away
  // unsaved edits.
  const seededFrom = useRef<string | null>(null)

  // Loading a different report replaces the whole editing session.
  useEffect(() => {
    const target = routeName ?? null
    if (seededFrom.current === target) return

    setResult(null)
    setVia(null)
    setError(null)
    setSaveAsName(null)

    if (!routeName) {
      seededFrom.current = null
      setText(BLANK_QUERY)
      setBaseline(BLANK_QUERY)
      setDescription('')
      setParameters([])
      setValues({})
      setShowDeclarations(false)
      return
    }
    // The list may not have arrived yet; the effect runs again when it does.
    if (!report) return
    seededFrom.current = report.name

    const serialised = JSON.stringify(report.query, null, 2)
    setText(serialised)
    setBaseline(serialised)
    setDescription(report.description)
    setParameters(report.parameters)
    setValues(initialValues(report))
    setShowDeclarations(report.parameters.length > 0)
  }, [routeName, report])

  const parsed = useMemo(() => parseQuery(text), [text])
  const declarationsChanged =
    report !== null && JSON.stringify(parameters) !== JSON.stringify(report.parameters)
  const dirty = text !== baseline || declarationsChanged

  const undeclared = useMemo(() => {
    if (!parsed.ok) return []
    const declared = new Set(parameters.map((param) => param.name))
    return [...collectPlaceholders(parsed.value)].filter((used) => !declared.has(used))
  }, [parsed, parameters])

  const bytes = queryByteLength(text)

  const runSaved = useRunReport()
  const preview = usePreview()
  const save = useSaveReport()
  const update = useUpdateReport()
  const remove = useDeleteReport()

  const pending = runSaved.isPending || preview.isPending

  // Editing the query invalidates whatever the last failure said about it.
  useEffect(() => setError(null), [text])

  /**
   * The one decision that matters on this page.
   *
   * An unmodified saved report goes through GET /reports/:name -- the same URL
   * an external caller would use -- so the run exercises the server's own
   * parameter resolution: required checks, declared defaults, and rejection of
   * unknown names. Anything edited or unsaved has no stored declaration to
   * resolve against, so it goes to POST /reports/preview with values typed here
   * instead. Using preview for both would silently test a different code path
   * from the one production callers hit.
   */
  const onRun = async () => {
    setError(null)

    try {
      if (report && !dirty) {
        setResult(await runSaved.mutateAsync({ name: report.name, params: values }))
        setVia('run')
        return
      }

      if (!parsed.ok) {
        setError(new Error(parsed.error))
        return
      }

      const resolved = resolveForPreview(parameters, values)
      if (resolved.errors.length > 0) {
        setError(new Error(resolved.errors.map((failure) => failure.message).join('\n')))
        return
      }

      setResult(
        await preview.mutateAsync({ query: parsed.value, parameters: resolved.values }),
      )
      setVia('preview')
    } catch (cause) {
      setError(cause)
    }
  }

  const onSaveChanges = async () => {
    setError(null)
    if (!parsed.ok || !report) return
    try {
      const saved = await update.mutateAsync({
        name: report.name,
        body: { query: parsed.value, parameters, description },
      })
      setBaseline(JSON.stringify(saved.query, null, 2))
    } catch (cause) {
      setError(cause)
    }
  }

  const onSaveAsNew = async () => {
    setError(null)
    if (!parsed.ok || !saveAsName) return
    try {
      const created = await save.mutateAsync({
        name: saveAsName,
        description,
        query: parsed.value,
        parameters,
      })
      setSaveAsName(null)
      navigate(`/r/${encodeURIComponent(created.name)}`)
    } catch (cause) {
      setError(cause)
    }
  }

  const onDelete = async () => {
    setError(null)
    if (!report) return
    try {
      await remove.mutateAsync(report.name)
      navigate('/')
    } catch (cause) {
      setError(cause)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-ink-800 px-4 py-3">
        <h1 className="font-mono text-sm text-ink-100">
          {report ? report.name : 'new query'}
          {dirty && <span className="ml-2 text-xs text-warn">• edited</span>}
        </h1>
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="description"
          className="min-w-40 flex-1 rounded border border-ink-800 bg-ink-950 px-2 py-1 text-xs outline-none focus:border-accent"
        />
      </header>

      <div className="min-h-0 flex-1 overflow-hidden rounded-none border-b border-ink-800">
        <QueryEditor value={text} onChange={setText} />
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 py-2">
        <button
          type="button"
          onClick={() => void onRun()}
          disabled={pending || (!parsed.ok && !(report && !dirty))}
          className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-ink-950 disabled:opacity-40"
        >
          {pending ? 'Running…' : 'Run'}
        </button>

        {report && (
          <button
            type="button"
            onClick={() => void onSaveChanges()}
            disabled={!dirty || !parsed.ok || update.isPending}
            className="rounded border border-ink-700 px-3 py-1.5 text-sm text-ink-100 disabled:opacity-40"
          >
            Save changes
          </button>
        )}

        {saveAsName === null ? (
          <button
            type="button"
            onClick={() => setSaveAsName(report ? `${report.name}-copy` : '')}
            disabled={!parsed.ok}
            className="rounded border border-ink-700 px-3 py-1.5 text-sm text-ink-100 disabled:opacity-40"
          >
            {report ? 'Save as new…' : 'Save report…'}
          </button>
        ) : (
          <span className="flex items-center gap-2">
            <input
              autoFocus
              value={saveAsName}
              onChange={(event) => setSaveAsName(event.target.value)}
              placeholder="report-name"
              className="w-48 rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => void onSaveAsNew()}
              disabled={saveAsName === '' || save.isPending}
              className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-ink-950 disabled:opacity-40"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setSaveAsName(null)}
              className="text-sm text-ink-400 hover:text-ink-100"
            >
              cancel
            </button>
          </span>
        )}

        <button
          type="button"
          onClick={() => setShowDeclarations((current) => !current)}
          className="rounded border border-ink-800 px-3 py-1.5 text-sm text-ink-300"
        >
          {showDeclarations ? 'Hide' : 'Declare'} parameters
          {parameters.length > 0 && ` (${parameters.length})`}
        </button>

        {report && (
          <button
            type="button"
            onClick={() => void onDelete()}
            className="ml-auto rounded px-3 py-1.5 text-sm text-ink-400 hover:text-bad"
          >
            Delete
          </button>
        )}

        <span
          className={`${report ? '' : 'ml-auto'} font-mono text-[11px] ${
            bytes > LIMITS.maxBytes ? 'text-bad' : 'text-ink-400'
          }`}
        >
          {formatBytes(bytes)} / {formatBytes(LIMITS.maxBytes)}
        </span>
      </div>

      {showDeclarations && (
        <div className="border-t border-ink-800 px-4 py-3">
          <div className="mb-2 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
            Declared parameters
          </div>
          <ParameterEditor parameters={parameters} onChange={setParameters} />
        </div>
      )}

      <ParameterPanel
        parameters={parameters}
        values={values}
        onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
        undeclared={undeclared}
      />

      {error !== null && (
        <div className="px-4 py-2">
          <ErrorBanner error={error} />
        </div>
      )}

      <div className="flex min-h-0 flex-[1.2] flex-col border-t border-ink-800 bg-ink-900">
        <ResultsPanel result={result} via={via} isPending={pending} />
      </div>
    </div>
  )
}

type Parsed =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; error: string }

function parseQuery(text: string): Parsed {
  try {
    const value: unknown = JSON.parse(text)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: 'A report query must be a JSON object.' }
    }
    return { ok: true, value: value as Record<string, unknown> }
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Invalid JSON' }
  }
}

/** Pre-fills the inputs with each parameter's declared default. */
function initialValues(report: Report): Record<string, string> {
  const values: Record<string, string> = {}
  for (const param of report.parameters) {
    if (param.default !== undefined) values[param.name] = String(param.default)
  }
  return values
}
