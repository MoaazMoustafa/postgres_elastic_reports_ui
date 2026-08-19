import { formatCell, formatNumber } from '../lib/format'

interface Bucket {
  key: unknown
  key_as_string?: string
  doc_count: number
  [name: string]: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** A metric aggregation: a single scalar under `value`. */
function scalarOf(value: unknown): number | string | null {
  if (!isRecord(value)) return null
  if ('value_as_string' in value) return String(value.value_as_string)
  if ('value' in value) {
    const inner = value.value
    if (typeof inner === 'number' || typeof inner === 'string') return inner
  }
  return null
}

/**
 * Renders the `aggregations` object recursively.
 *
 * Elasticsearch aggregation responses are a small zoo of shapes, and rather
 * than enumerate them the view keys off structure: a node with `buckets` is a
 * bucket aggregation and becomes a table; a node with a scalar `value` is a
 * metric and becomes a stat. Anything else falls through to formatted JSON, so
 * an aggregation this code has never seen is still readable instead of blank.
 */
export function AggregationsView({ aggregations }: { aggregations: Record<string, unknown> }) {
  return (
    <div className="space-y-5 p-4">
      {Object.entries(aggregations).map(([name, node]) => (
        <AggregationNode key={name} name={name} node={node} />
      ))}
    </div>
  )
}

function AggregationNode({ name, node }: { name: string; node: unknown }) {
  const buckets = isRecord(node) && Array.isArray(node.buckets) ? (node.buckets as Bucket[]) : null

  if (buckets) return <BucketTable name={name} node={node as Record<string, unknown>} buckets={buckets} />

  const scalar = scalarOf(node)
  if (scalar !== null) {
    return (
      <div>
        <Label name={name} />
        <div className="font-mono text-lg text-ink-100">{formatCell(scalar)}</div>
      </div>
    )
  }

  // Multi-value metrics (stats, percentiles) and anything unrecognised.
  return (
    <div>
      <Label name={name} />
      <pre className="overflow-x-auto rounded bg-ink-950 p-3 font-mono text-xs text-ink-300">
        {JSON.stringify(node, null, 2)}
      </pre>
    </div>
  )
}

function BucketTable({
  name,
  node,
  buckets,
}: {
  name: string
  node: Record<string, unknown>
  buckets: Bucket[]
}) {
  // Sub-aggregation columns: any bucket key that is an object, in first-bucket
  // order. Nested bucket aggregations get their own tables below instead.
  const first = buckets[0] ?? {}
  const subNames = Object.keys(first).filter(
    (key) => key !== 'key' && key !== 'key_as_string' && key !== 'doc_count',
  )
  const scalarSubs = subNames.filter((key) => scalarOf(first[key]) !== null)
  const nestedSubs = subNames.filter((key) => !scalarSubs.includes(key))

  const otherCount = typeof node.sum_other_doc_count === 'number' ? node.sum_other_doc_count : 0

  return (
    <div>
      <Label name={name} count={buckets.length} />

      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-ink-400">
            <th className="border-b border-ink-800 px-3 py-2 font-medium">key</th>
            <th className="border-b border-ink-800 px-3 py-2 font-medium">doc_count</th>
            {scalarSubs.map((sub) => (
              <th key={sub} className="border-b border-ink-800 px-3 py-2 font-medium">
                {sub}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {buckets.map((bucket, index) => (
            <tr key={index} className="hover:bg-ink-850">
              <td className="border-b border-ink-850 px-3 py-1.5 text-ink-100">
                {formatCell(bucket.key_as_string ?? bucket.key)}
              </td>
              <td className="border-b border-ink-850 px-3 py-1.5 text-ink-300">
                {formatNumber(bucket.doc_count)}
              </td>
              {scalarSubs.map((sub) => (
                <td key={sub} className="border-b border-ink-850 px-3 py-1.5 text-ink-300">
                  {formatCell(scalarOf(bucket[sub]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {otherCount > 0 && (
        <p className="mt-1 px-3 text-[11px] text-warn">
          {formatNumber(otherCount)} documents fell outside the returned buckets —
          raise the aggregation&apos;s <code>size</code> to include them.
        </p>
      )}

      {nestedSubs.length > 0 && (
        <div className="mt-3 space-y-4 border-l border-ink-800 pl-4">
          {buckets.map((bucket, index) =>
            nestedSubs.map((sub) => (
              <AggregationNode
                key={`${index}-${sub}`}
                name={`${formatCell(bucket.key_as_string ?? bucket.key)} › ${sub}`}
                node={bucket[sub]}
              />
            )),
          )}
        </div>
      )}
    </div>
  )
}

function Label({ name, count }: { name: string; count?: number }) {
  return (
    <div className="mb-1 flex items-baseline gap-2">
      <span className="font-mono text-sm text-accent">{name}</span>
      {count !== undefined && (
        <span className="text-[11px] text-ink-400">
          {count} bucket{count === 1 ? '' : 's'}
        </span>
      )}
    </div>
  )
}
