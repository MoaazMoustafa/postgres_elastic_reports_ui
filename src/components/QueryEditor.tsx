import { useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { json, jsonParseLinter } from '@codemirror/lang-json'
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint'
import { EditorView } from '@codemirror/view'
import { guardrailDiagnostics } from '../lib/guardrails'

const syntaxLinter = jsonParseLinter()

/**
 * Two linters, in order. The syntax one runs first and short-circuits: there is
 * no point complaining that an aggregation is too large in a document that does
 * not parse, and the guardrail walk needs a parseable tree anyway.
 */
const combined = linter((view): Diagnostic[] => {
  const syntax = syntaxLinter(view)
  if (syntax.length > 0) return syntax
  return guardrailDiagnostics(view.state.doc.toString())
})

const appearance = EditorView.theme({
  '&': { fontSize: '13px' },
  '.cm-content': { fontFamily: 'var(--font-mono)', padding: '10px 0' },
  '.cm-line': { padding: '0 12px' },
})

interface Props {
  value: string
  onChange: (value: string) => void
}

export function QueryEditor({ value, onChange }: Props) {
  const extensions = useMemo(
    () => [json(), combined, lintGutter(), appearance, EditorView.lineWrapping],
    [],
  )

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      theme="dark"
      extensions={extensions}
      height="100%"
      basicSetup={{
        foldGutter: true,
        highlightActiveLine: false,
        autocompletion: false,
      }}
    />
  )
}
