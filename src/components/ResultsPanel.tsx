import { useState } from 'react'
import type { RunResult } from '../api/types'
import { formatNumber } from '../lib/format'
import { AggregationsView } from './AggregationsView'
import { HitsTable } from './HitsTable'

interface Props {
  result: RunResult | null
  /** Which endpoint produced it, so it is obvious which path ran. */
  via: 'run' | 'preview' | null
  isPending: boolean
}

export function ResultsPanel({ result, via, isPending }: Props) {
  const [raw, setRaw] = useState(false)

  if (isPending) {
    return <p className="px-4 py-6 text-sm text-ink-400">Running…</p>
  }
  if (!result) {
    return (
      <p className="px-4 py-6 text-sm text-ink-400">
        Run the query to see results.
      </p>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-800 px-4 py-2 text-xs">
        <span className="text-ink-300">{result.tookMs} ms</span>
        <span className="text-ink-300">{formatNumber(result.total)} hits</span>

        {via && (
          <span className="rounded bg-ink-800 px-2 py-0.5 font-mono text-[10px] text-ink-400">
            {via === 'run' ? 'GET /reports/:name' : 'POST /reports/preview'}
          </span>
        )}

        {/*
          Elasticsearch returns partial results with these flags rather than
          failing, so a truncated answer looks exactly like a complete one
          unless the UI says otherwise. Hence badges, not a footnote.
        */}
        {result.timedOut && <Badge>partial — timed out</Badge>}
        {result.terminatedEarly && <Badge>approximate — terminated early</Badge>}

        <button
          type="button"
          onClick={() => setRaw((current) => !current)}
          className="ml-auto rounded border border-ink-700 px-2 py-0.5 text-[11px] text-ink-300 hover:border-ink-600"
        >
          {raw ? 'rendered' : 'raw JSON'}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {raw ? (
          <pre className="p-4 font-mono text-xs leading-relaxed text-ink-300">
            {JSON.stringify(result, null, 2)}
          </pre>
        ) : (
          <>
            {result.aggregations && <AggregationsView aggregations={result.aggregations} />}
            {result.hits && <HitsTable hits={result.hits} />}
            {!result.aggregations && !result.hits && (
              <p className="px-4 py-6 text-sm text-ink-400">
                The query returned no hits and no aggregations — it used{' '}
                <code className="font-mono">size: 0</code> with nothing to aggregate.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-warn/50 bg-warn/10 px-2 py-0.5 text-[11px] text-warn">
      {children}
    </span>
  )
}
