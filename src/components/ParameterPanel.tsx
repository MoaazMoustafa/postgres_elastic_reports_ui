import type { ReportParameter } from '../api/types'
import { defaultAsText } from '../lib/params'

interface Props {
  parameters: ReportParameter[]
  values: Record<string, string>
  onChange: (name: string, value: string) => void
  /** Placeholders in the query with no matching declaration. */
  undeclared: string[]
}

/**
 * Inputs are all text, whatever the declared type. That is not laziness: the
 * saved-report path really does send these as query-string text and let the
 * server type them, so a text box is an honest representation of what a caller
 * can send -- including Elasticsearch date math like "now-7d", which a native
 * date picker could not express.
 */
export function ParameterPanel({ parameters, values, onChange, undeclared }: Props) {
  if (parameters.length === 0 && undeclared.length === 0) return null

  return (
    <div className="border-t border-ink-800 px-4 py-3">
      <div className="mb-2 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
        Parameters
      </div>

      {undeclared.length > 0 && (
        <p className="mb-3 rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
          The query uses {undeclared.map((n) => `{{${n}}}`).join(', ')} with no
          declaration. Declare them below, or saving will be rejected.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {parameters.map((param) => (
          <label key={param.name} className="flex flex-col gap-1">
            <span className="font-mono text-xs text-ink-300">
              {param.name}
              <span className="ml-1 text-ink-400">{param.type}</span>
              {param.required && <span className="ml-1 text-bad">*</span>}
            </span>
            <input
              value={values[param.name] ?? ''}
              onChange={(event) => onChange(param.name, event.target.value)}
              placeholder={
                param.default !== undefined
                  ? `default: ${defaultAsText(param.default)}`
                  : param.type
              }
              title={param.description}
              className="w-44 rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-xs text-ink-100 outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>
    </div>
  )
}
