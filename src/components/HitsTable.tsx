import type { Hit } from '../api/types'
import { formatCell } from '../lib/format'

/**
 * Columns are the union of keys across the returned documents, not a fixed
 * list, because a report can ask for any `_source` subset it likes. `id` is
 * pinned first; `score` is dropped when nothing scored (a pure filter query
 * returns null scores, and a column of dashes is noise).
 */
export function HitsTable({ hits }: { hits: Hit[] }) {
  if (hits.length === 0) {
    return <p className="px-4 py-6 text-sm text-ink-400">No documents matched.</p>
  }

  const scored = hits.some((hit) => hit.score !== null && hit.score !== undefined)
  const seen = new Set<string>()
  for (const hit of hits) {
    for (const key of Object.keys(hit)) {
      if (key !== 'id' && key !== 'score') seen.add(key)
    }
  }
  const columns = ['id', ...(scored ? ['score'] : []), ...seen]

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-ink-900">
          <tr className="text-ink-400">
            {columns.map((column) => (
              <th key={column} className="border-b border-ink-800 px-3 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {hits.map((hit, index) => (
            <tr key={hit.id ?? index} className="hover:bg-ink-850">
              {columns.map((column) => (
                <td
                  key={column}
                  className="max-w-80 truncate border-b border-ink-850 px-3 py-1.5 text-ink-100"
                  title={formatCell(hit[column])}
                >
                  {formatCell(hit[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
