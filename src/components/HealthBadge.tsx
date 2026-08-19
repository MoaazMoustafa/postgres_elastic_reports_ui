import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useHealth } from '../api/reports'

export function HealthBadge() {
  const { data, isError, isLoading } = useHealth()
  const client = useQueryClient()
  const wasDown = useRef(false)

  // The health poll is the only thing that notices the backend coming back, so
  // it is also what clears the failed report list. Without this the sidebar
  // stays stuck on "API unreachable" until a manual reload, even though the
  // next query would succeed.
  useEffect(() => {
    if (isError) {
      wasDown.current = true
    } else if (data && wasDown.current) {
      wasDown.current = false
      void client.invalidateQueries({ queryKey: ['reports'] })
    }
  }, [isError, data, client])

  const [color, label] = isLoading
    ? ['bg-ink-600', 'checking…']
    : isError
      ? ['bg-bad', 'API unreachable']
      : data?.postgres === 'reachable'
        ? ['bg-good', 'API healthy']
        : ['bg-warn', `API up, postgres ${data?.postgres ?? 'unknown'}`]

  return (
    <span className="flex items-center gap-2 text-xs text-ink-400">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  )
}
