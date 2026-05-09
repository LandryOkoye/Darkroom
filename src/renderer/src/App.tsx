import { useEffect, useMemo, useState } from 'react'
import type { QueryResult, WorkspaceState } from '../../shared/darkroom'

function App(): React.JSX.Element {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null)
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<QueryResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    window.api.getState().then(setWorkspace)
  }, [])

  const docsCount = workspace?.documents.length ?? 0
  const chunksCount = workspace?.chunks.length ?? 0
  const confidenceLabel = useMemo(() => {
    if (!result) return 'N/A'
    if (result.confidence >= 0.45) return 'High'
    if (result.confidence >= 0.3) return 'Medium'
    return 'Low'
  }, [result])

  const onIngest = async (): Promise<void> => {
    const filePaths = await window.api.pickFiles()
    if (!filePaths.length) return
    setBusy(true)
    try {
      const state = await window.api.ingest(filePaths)
      setWorkspace(state)
    } finally {
      setBusy(false)
    }
  }

  const onQuery = async (): Promise<void> => {
    if (!question.trim()) return
    setBusy(true)
    try {
      setResult(await window.api.query(question))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <aside className="panel">
        <h2>Collection</h2>
        <p>{workspace?.name ?? 'Loading...'}</p>
        <p>{docsCount} docs</p>
        <p>{chunksCount} chunks</p>
        <button disabled={busy} onClick={onIngest}>
          Ingest .txt/.md files
        </button>
        <ul>
          {(workspace?.documents ?? []).map((doc) => (
            <li key={doc.id}>
              <strong>{doc.name}</strong>
              <span>
                {' '}
                {doc.status} · {doc.chunks} chunks
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="panel">
        <h2>Query</h2>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question across your local corpus..."
        />
        <button disabled={busy} onClick={onQuery}>
          Run Local Query
        </button>
        <p>Confidence: {confidenceLabel}</p>
        <pre>{result?.answer ?? 'No query yet.'}</pre>
      </main>

      <section className="panel">
        <h2>Citations</h2>
        <ol>
          {(result?.citations ?? []).map((citation) => (
            <li key={citation.chunkId}>
              <strong>{citation.source}</strong> p.{citation.page} ({citation.score.toFixed(3)})
              <p>{citation.excerpt}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

export default App
