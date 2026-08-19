import { Outlet } from 'react-router-dom'
import { HealthBadge } from './components/HealthBadge'
import { ReportList } from './components/ReportList'

export function App() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-4 border-b border-ink-800 bg-ink-900 px-4 py-2">
        <span className="text-sm font-semibold text-ink-100">Reports sandbox</span>
        <span className="text-xs text-ink-400">
          Elasticsearch queries, saved to Postgres and run by name
        </span>
        <span className="ml-auto">
          <HealthBadge />
        </span>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="w-64 shrink-0 border-r border-ink-800 bg-ink-900">
          <ReportList />
        </aside>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
