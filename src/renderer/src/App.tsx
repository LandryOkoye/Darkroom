import { useEffect, useMemo, useState } from 'react'
import type {
  DashboardState,
  ModelConfig,
  ModelStatus,
  QueryResult,
  WorkspaceState
} from '../../shared/darkroom'

function App(): React.JSX.Element {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null)
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<QueryResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [modelConfig, setModelConfig] = useState<ModelConfig>({
    embeddingModelPath: '',
    llmModelPath: ''
  })
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null)
  const [dashboard, setDashboard] = useState<DashboardState | null>(null)

  // Theme state
  const [isDarkTheme, setIsDarkTheme] = useState(() => {
    // Check if user has a preference, default to light as per requirements
    return false;
  })

  useEffect(() => {
    // Apply theme
    document.documentElement.setAttribute('data-theme', isDarkTheme ? 'dark' : 'light')
  }, [isDarkTheme])

  useEffect(() => {
    const bootstrap = async (): Promise<void> => {
      const [state, config, status, dash] = await Promise.all([
        window.api.getState(),
        window.api.getModelConfig(),
        window.api.getModelStatus(),
        window.api.getDashboard()
      ])
      setWorkspace(state)
      setModelConfig(config)
      setModelStatus(status)
      setDashboard(dash)
    }
    bootstrap()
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
      setDashboard(await window.api.getDashboard())
    } finally {
      setBusy(false)
    }
  }

  const onQuery = async (): Promise<void> => {
    if (!question.trim()) return
    setBusy(true)
    try {
      setResult(await window.api.query(question))
      setDashboard(await window.api.getDashboard())
    } finally {
      setBusy(false)
    }
  }

  const onSaveModelConfig = async (): Promise<void> => {
    setBusy(true)
    try {
      const saved = await window.api.setModelConfig(modelConfig)
      setModelConfig(saved)
      setModelStatus(await window.api.getModelStatus())
      setDashboard(await window.api.getDashboard())
    } finally {
      setBusy(false)
    }
  }

  const onPickModelPath = async (kind: 'embedding' | 'llm'): Promise<void> => {
    const selected = await window.api.pickModelFile()
    if (!selected) return
    setModelConfig((s) => ({
      ...s,
      embeddingModelPath: kind === 'embedding' ? selected : s.embeddingModelPath,
      llmModelPath: kind === 'llm' ? selected : s.llmModelPath
    }))
  }

  const onTestModelLoad = async (): Promise<void> => {
    setBusy(true)
    try {
      const status = await window.api.testModelLoad()
      setModelStatus(status)
      setDashboard(await window.api.getDashboard())
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <header className="app-header">
        <h1 className="app-title">Darkroom</h1>
        <button 
          className="theme-toggle" 
          onClick={() => setIsDarkTheme(!isDarkTheme)}
          title={`Switch to ${isDarkTheme ? 'Light' : 'Dark'} Mode`}
        >
          {isDarkTheme ? (
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
          )}
        </button>
      </header>
      
      <div className="app-content">
        <aside className="panel">
          <h2>Collection</h2>
          <div className="stat-grid">
            <div className="stat-item">
              <span>Docs</span>
              <div className="stat-value">{docsCount}</div>
            </div>
            <div className="stat-item">
              <span>Chunks</span>
              <div className="stat-value">{chunksCount}</div>
            </div>
          </div>
          
          <p><strong>{workspace?.name ?? 'Loading workspace...'}</strong></p>
          
          <button disabled={busy} onClick={onIngest}>
            Ingest Files/Folders
          </button>
          
          <h3>Local Models</h3>
          <div className="input-group">
            <input
              value={modelConfig.embeddingModelPath}
              onChange={(e) => setModelConfig((s) => ({ ...s, embeddingModelPath: e.target.value }))}
              placeholder="Embedding model path (.gguf)"
            />
            <button className="btn-secondary" disabled={busy} onClick={() => onPickModelPath('embedding')}>
              Pick Embedding Model
            </button>
          </div>
          
          <div className="input-group">
            <input
              value={modelConfig.llmModelPath}
              onChange={(e) => setModelConfig((s) => ({ ...s, llmModelPath: e.target.value }))}
              placeholder="LLM model path (.gguf)"
            />
            <button className="btn-secondary" disabled={busy} onClick={() => onPickModelPath('llm')}>
              Pick LLM Model
            </button>
          </div>
          
          <button disabled={busy} onClick={onSaveModelConfig}>
            Save Configuration
          </button>
          <button className="btn-secondary" disabled={busy} onClick={onTestModelLoad}>
            Test Model Load
          </button>
          
          <h3>Model Status</h3>
          <ul className="doc-list" style={{ marginTop: '-8px' }}>
            <li>
              <span className="doc-name">Embeddings</span>
              <span className="doc-meta">{modelStatus?.usingQvacEmbeddings ? 'QVAC Ready' : 'Fallback'}</span>
            </li>
            <li>
              <span className="doc-name">LLM</span>
              <span className="doc-meta">{modelStatus?.usingQvacLlm ? 'QVAC Ready' : 'Fallback'}</span>
            </li>
            <li>
              <span className="doc-name">Error State</span>
              <span className="doc-meta">{modelStatus?.lastError ?? 'None'}</span>
            </li>
          </ul>

          <h3>Documents</h3>
          <ul className="doc-list">
            {(workspace?.documents ?? []).map((doc) => (
              <li key={doc.id}>
                <span className="doc-name" title={doc.name}>{doc.name}</span>
                <span className="doc-meta">
                  {doc.status} &bull; {doc.chunks} ch.
                </span>
              </li>
            ))}
            {!(workspace?.documents?.length) && <li style={{ justifyContent: 'center' }}><span>No documents</span></li>}
          </ul>
        </aside>

        <main className="panel">
          <h2>Query Engine</h2>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question across your local corpus... (e.g. 'What are the key findings?')"
          />
          <button disabled={busy} onClick={onQuery}>
            Run Local Query
          </button>
          
          <div className="result-box">
            <h2 style={{ fontSize: '1rem', marginBottom: '12px' }}>
              Answer
              {result && <span className="confidence-badge">Confidence: {confidenceLabel}</span>}
            </h2>
            <pre>{result?.answer ?? 'Awaiting query...'}</pre>
          </div>
        </main>

        <section className="panel">
          <h2>Dashboard</h2>
          
          <div className="stat-grid" style={{ marginBottom: '16px' }}>
            <div className="stat-item">
              <span>Ready</span>
              <div className="stat-value">{dashboard?.readyDocuments ?? 0}</div>
            </div>
            <div className="stat-item">
              <span>Processing</span>
              <div className="stat-value">{dashboard?.processingDocuments ?? 0}</div>
            </div>
            <div className="stat-item">
              <span>Errors</span>
              <div className="stat-value">{dashboard?.erroredDocuments ?? 0}</div>
            </div>
            <div className="stat-item">
              <span>Network</span>
              <div className="stat-value">{dashboard?.outboundConnections ?? 0}</div>
            </div>
          </div>
          <p style={{ fontSize: '0.75rem', textAlign: 'right' }}>
            Last updated: {dashboard?.updatedAt ?? 'N/A'}
          </p>
          
          <h3>Citations</h3>
          <ol className="citation-list">
            {(result?.citations ?? []).map((citation) => (
              <li key={citation.chunkId}>
                <div className="citation-header">
                  <span className="citation-source">{citation.source} <span style={{fontWeight: 'normal', color: 'var(--ink-muted)'}}>(p.{citation.page})</span></span>
                  <span className="citation-score">Score: {citation.score.toFixed(3)}</span>
                </div>
                <p className="citation-excerpt">&quot;{citation.excerpt}&quot;</p>
              </li>
            ))}
            {!(result?.citations?.length) && <li style={{ textAlign: 'center', background: 'transparent', border: 'none' }}><span>No citations</span></li>}
          </ol>
        </section>
      </div>
    </>
  )
}

export default App
