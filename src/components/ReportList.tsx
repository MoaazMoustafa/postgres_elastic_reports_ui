import { NavLink } from 'react-router-dom'
import { useReports } from '../api/reports'
import { ErrorBanner } from './ErrorBanner'

export function ReportList() {
  const { data: reports, isLoading, error } = useReports()

  return (
    <nav className="flex h-full flex-col">
      <NavLink
        to="/"
        end
        className={({ isActive }) =>
          `mx-3 mt-3 rounded border border-dashed px-3 py-2 text-sm transition ${
            isActive
              ? 'border-accent bg-accent-dim/30 text-ink-100'
              : 'border-ink-700 text-ink-400 hover:border-ink-600 hover:text-ink-100'
          }`
        }
      >
        + New query
      </NavLink>

      <div className="px-3 pt-5 pb-2 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
        Saved reports
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {isLoading && <p className="px-1 text-sm text-ink-400">Loading…</p>}
        {error && <ErrorBanner error={error} />}
        {reports?.length === 0 && (
          <p className="px-1 text-sm text-ink-400">
            None yet. Write a query and save it.
          </p>
        )}
        <ul className="space-y-1">
          {reports?.map((report) => (
            <li key={report.id}>
              <NavLink
                to={`/r/${encodeURIComponent(report.name)}`}
                className={({ isActive }) =>
                  `block rounded px-3 py-2 text-sm transition ${
                    isActive
                      ? 'bg-accent-dim/40 text-ink-100'
                      : 'text-ink-300 hover:bg-ink-850'
                  }`
                }
              >
                <span className="font-mono">{report.name}</span>
                {report.parameters.length > 0 && (
                  <span className="ml-2 text-[10px] text-ink-400">
                    {report.parameters.length}p
                  </span>
                )}
                {report.description && (
                  <span className="mt-0.5 block truncate text-[11px] text-ink-400">
                    {report.description}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}
