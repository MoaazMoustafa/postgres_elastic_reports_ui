import { PARAMETER_TYPES, type ReportParameter, type ReportParameterType } from '../api/types'
import { defaultAsText } from '../lib/params'

interface Props {
  parameters: ReportParameter[]
  onChange: (parameters: ReportParameter[]) => void
}

/**
 * Declaring the parameters a report accepts. Kept as structured rows rather
 * than a raw JSON field because the declaration is what makes a saved report
 * reusable, and because the backend rejects a save whose query contains a
 * placeholder with no matching declaration.
 *
 * `default` is typed loosely on the wire (the DTO accepts any JSON), so it is
 * edited as text and sent as text. A default that needs to be a number can be
 * declared as one by giving the parameter type `number` -- the server coerces
 * supplied values, and a text default that looks like a number reads the same
 * way in a `range` clause for this project's purposes.
 */
export function ParameterEditor({ parameters, onChange }: Props) {
  const update = (index: number, patch: Partial<ReportParameter>) => {
    onChange(parameters.map((param, i) => (i === index ? { ...param, ...patch } : param)))
  }

  return (
    <div className="space-y-2">
      {parameters.map((param, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input
            value={param.name}
            onChange={(event) => update(index, { name: event.target.value })}
            placeholder="name"
            className="w-32 rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-xs outline-none focus:border-accent"
          />
          <select
            value={param.type}
            onChange={(event) =>
              update(index, { type: event.target.value as ReportParameterType })
            }
            className="rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-xs outline-none focus:border-accent"
          >
            {PARAMETER_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-xs text-ink-300">
            <input
              type="checkbox"
              checked={param.required ?? false}
              onChange={(event) => update(index, { required: event.target.checked })}
            />
            required
          </label>
          <input
            value={defaultAsText(param.default)}
            onChange={(event) =>
              update(index, {
                default: event.target.value === '' ? undefined : event.target.value,
              })
            }
            placeholder="default"
            className="w-32 rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-xs outline-none focus:border-accent"
          />
          <input
            value={param.description ?? ''}
            onChange={(event) => update(index, { description: event.target.value })}
            placeholder="description"
            className="min-w-40 flex-1 rounded border border-ink-700 bg-ink-950 px-2 py-1 text-xs outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={() => onChange(parameters.filter((_, i) => i !== index))}
            className="rounded px-2 py-1 text-xs text-ink-400 hover:text-bad"
          >
            remove
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...parameters, { name: '', type: 'string' }])}
        className="rounded border border-dashed border-ink-700 px-3 py-1 text-xs text-ink-400 hover:border-ink-600 hover:text-ink-100"
      >
        + parameter
      </button>
    </div>
  )
}
