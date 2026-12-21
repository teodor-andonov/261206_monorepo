import { useEffect, useRef, useState } from 'react'
import { EditorState, Transaction } from '@codemirror/state'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { basicSetup, EditorView } from 'codemirror'
import { lintGutter, setDiagnostics } from '@codemirror/lint'
import type { DiagnosticRequest, DiagnosticResponse, SourceFile } from '../authoring/diagnostics.ts'

const external = Transaction.addToHistory.of(false)
const theme = EditorView.theme({
  '&': { maxHeight: '55vh', backgroundColor: 'var(--background)', color: 'var(--foreground)' },
  '.cm-gutters': { backgroundColor: 'var(--muted)', color: 'var(--muted-foreground)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--accent)' },
  '.cm-cursor': { borderLeftColor: 'var(--foreground)' },
  '.cm-scroller': { overflow: 'auto' },
})

export function SourceEditor({ path, text, onEdit, projectSources, revision }: {
  path: string
  text: string
  onEdit: (text: string) => void
  projectSources: () => SourceFile[]
  revision: number
}) {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | undefined>(undefined)
  const worker = useRef<Worker | undefined>(undefined)
  const request = useRef({ id: 0, text: '' })
  const [typeStatus, setTypeStatus] = useState('')
  const current = useRef({ text, onEdit, projectSources })
  const typed = path.endsWith('.ts')

  useEffect(() => {
    current.current = { text, onEdit, projectSources }
    const view = editor.current
    if (view && text !== view.state.sliceDoc()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: external })
    }
  }, [text, onEdit, projectSources])

  useEffect(() => {
    if (!host.current) return
    const separator = current.current.text.includes('\r\n') ? '\r\n' : '\n'
    const view = new EditorView({
      parent: host.current,
      doc: current.current.text,
      extensions: [
        basicSetup,
        theme,
        EditorState.lineSeparator.of(separator),
        path.endsWith('.json') ? json() : typed ? [javascript({ typescript: true }), lintGutter()] :
          /\.m?js$/i.test(path) ? javascript() : [],
        EditorView.contentAttributes.of({ 'aria-label': 'Source editor' }),
        EditorView.updateListener.of(update => {
          if (update.docChanged && !update.transactions.some(tr => tr.annotation(Transaction.addToHistory) === false)) {
            current.current.onEdit(update.state.sliceDoc())
          }
        }),
      ],
    })
    editor.current = view
    return () => {
      view.destroy()
      editor.current = undefined
    }
  }, [path, typed])

  useEffect(() => {
    if (!typed) return
    const instance = new Worker(new URL('../authoring/diagnostics-worker.ts', import.meta.url), { type: 'module' })
    worker.current = instance
    instance.onmessage = ({ data }: MessageEvent<DiagnosticResponse>) => {
      const view = editor.current
      if (!view || data.id !== request.current.id || view.state.doc.toString() !== request.current.text) return
      view.dispatch(setDiagnostics(view.state, data.diagnostics.map(({ from, to, message }) =>
        ({ from, to, message, severity: 'error', source: 'TypeScript' }))))
      setTypeStatus(data.error ? 'TypeScript diagnostics unavailable' : data.diagnostics.length ?
        `TypeScript: ${data.diagnostics[0].message}` : '')
    }
    instance.onerror = () => setTypeStatus('TypeScript diagnostics unavailable')
    return () => {
      instance.terminate()
      worker.current = undefined
    }
  }, [path, typed])

  useEffect(() => {
    if (!typed) return
    const id = request.current.id + 1
    request.current = { id, text: text.replace(/\r\n?/g, '\n') }
    const timer = window.setTimeout(() => {
      const files = current.current.projectSources().filter(file => file.path !== path)
      const payload: DiagnosticRequest = { id, path, files: [...files, { path, text }] }
      worker.current?.postMessage(payload)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [path, text, revision, typed])

  return <>
    <div ref={host} className="overflow-hidden rounded-lg border" />
    {typeStatus && <p aria-live="polite" className="text-sm text-destructive">{typeStatus}</p>}
  </>
}
