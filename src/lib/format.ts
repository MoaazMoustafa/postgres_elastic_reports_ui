export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

/** Compact rendering of an arbitrary Elasticsearch field value for a table cell. */
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return value.map(formatCell).join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  if (typeof value === 'number') {
    return Number.isInteger(value) ? formatNumber(value) : value.toFixed(2)
  }
  return String(value)
}
