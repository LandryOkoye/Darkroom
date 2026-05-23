import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

type DocumentStatus = 'ready' | 'processing' | 'error'

interface SourceDocument {
  id: string
  path: string
  name: string
  hash: string
  status: DocumentStatus
  chunks: number
}

interface Chunk {
  id: string
  documentId: string
  source: string
  page: number
  charOffset: number
  text: string
  vector: number[]
}

interface WorkspaceState {
  name: string
  documents: SourceDocument[]
  chunks: Chunk[]
  updatedAt: string
}

interface ModelConfig {
  embeddingModelPath: string
  llmModelPath: string
}

interface ModelStatus {
  embeddingConfigured: boolean
  llmConfigured: boolean
  embeddingLoaded: boolean
  llmLoaded: boolean
  usingQvacEmbeddings: boolean
  usingQvacLlm: boolean
  lastError: string | null
}

interface DashboardState {
  workspaceName: string
  documents: number
  chunks: number
  readyDocuments: number
  processingDocuments: number
  erroredDocuments: number
  updatedAt: string
  outboundConnections: number
  modelStatus: ModelStatus
}

interface QueryResult {
  answer: string
  citations: Array<{ chunkId: string; source: string; page: number; score: number; excerpt: string }>
  confidence: number
}

const VECTOR_SIZE = 256
const CHUNK_SIZE = 1600
const CHUNK_OVERLAP = 100
const SUPPORTED_EXTENSIONS = new Set(['.txt', '.md', '.pdf', '.docx'])

function hashText(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}

function splitIntoChunks(text: string): Array<{ text: string; charOffset: number }> {
  const trimmed = text.trim()
  if (!trimmed) return []

  const chunks: Array<{ text: string; charOffset: number }> = []
  let start = 0
  while (start < trimmed.length) {
    const end = Math.min(start + CHUNK_SIZE, trimmed.length)
    const chunk = trimmed.slice(start, end).trim()
    if (chunk) chunks.push({ text: chunk, charOffset: start })
    if (end >= trimmed.length) break
    start = Math.max(0, end - CHUNK_OVERLAP)
  }
  return chunks
}

function embedText(text: string): number[] {
  const vector = new Array<number>(VECTOR_SIZE).fill(0)
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean)
  for (const token of tokens) {
    const tokenHash = hashText(token)
    const idx = parseInt(tokenHash.slice(0, 8), 16) % VECTOR_SIZE
    vector[idx] += 1
  }
  const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0)) || 1
  return vector.map((v) => v / magnitude)
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) dot += a[i] * b[i]
  return dot
}

function buildAnswer(question: string, hits: QueryResult['citations']): string {
  if (!hits.length) return 'Not found in corpus.'
  const lines = hits.slice(0, 3).map((hit) => {
    return `- ${hit.source} (p.${hit.page}): ${hit.excerpt}`
  })
  return `Question: ${question}\nMost relevant evidence:\n${lines.join('\n')}`
}

function isLikelyGreetingOrSmallTalk(input: string): boolean {
  const normalized = input.trim().toLowerCase()
  if (!normalized) return false
  const smallTalk = new Set([
    'hi',
    'hello',
    'hey',
    'good morning',
    'good afternoon',
    'good evening',
    'how are you'
  ])
  return smallTalk.has(normalized)
}

export class DarkroomService {
  private readonly workspaceFile: string
  private readonly configFile: string
  private embeddingModelId: string | null = null
  private llmModelId: string | null = null
  private loadedEmbeddingPath: string | null = null
  private loadedLlmPath: string | null = null
  private lastModelError: string | null = null

  constructor(baseDir: string) {
    this.workspaceFile = path.join(baseDir, 'workspaces', 'default', 'index.json')
    this.configFile = path.join(baseDir, 'config.json')
  }

  private async ensureWorkspace(): Promise<void> {
    await mkdir(path.dirname(this.workspaceFile), { recursive: true })
  }

  private async readWorkspace(): Promise<WorkspaceState> {
    await this.ensureWorkspace()
    try {
      const raw = await readFile(this.workspaceFile, 'utf-8')
      return JSON.parse(raw) as WorkspaceState
    } catch {
      return { name: 'Default Workspace', documents: [], chunks: [], updatedAt: new Date().toISOString() }
    }
  }

  private async writeWorkspace(state: WorkspaceState): Promise<void> {
    state.updatedAt = new Date().toISOString()
    await writeFile(this.workspaceFile, JSON.stringify(state, null, 2), 'utf-8')
  }

  async getState(): Promise<WorkspaceState> {
    return this.readWorkspace()
  }

  async getModelConfig(): Promise<ModelConfig> {
    await this.ensureWorkspace()
    try {
      const raw = await readFile(this.configFile, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<ModelConfig>
      return {
        embeddingModelPath: parsed.embeddingModelPath ?? '',
        llmModelPath: parsed.llmModelPath ?? ''
      }
    } catch {
      return { embeddingModelPath: '', llmModelPath: '' }
    }
  }

  async setModelConfig(config: ModelConfig): Promise<ModelConfig> {
    await writeFile(this.configFile, JSON.stringify(config, null, 2), 'utf-8')
    this.embeddingModelId = null
    this.llmModelId = null
    this.loadedEmbeddingPath = null
    this.loadedLlmPath = null
    this.lastModelError = null
    return config
  }

  private async ensureModelsLoaded(): Promise<void> {
    const config = await this.getModelConfig()
    if (!config.embeddingModelPath || !config.llmModelPath) return

    try {
      const qvac = await import('@qvac/sdk')

      if (!this.embeddingModelId || this.loadedEmbeddingPath !== config.embeddingModelPath) {
        this.embeddingModelId = await qvac.loadModel({
          modelSrc: config.embeddingModelPath,
          modelType: 'llamacpp-embedding'
        })
        this.loadedEmbeddingPath = config.embeddingModelPath
      }

      if (!this.llmModelId || this.loadedLlmPath !== config.llmModelPath) {
        this.llmModelId = await qvac.loadModel({
          modelSrc: config.llmModelPath,
          modelType: 'llm'
        })
        this.loadedLlmPath = config.llmModelPath
      }
      this.lastModelError = null
    } catch (error) {
      this.lastModelError = error instanceof Error ? error.message : String(error)
      throw error
    }
  }

  async testModelLoad(): Promise<ModelStatus> {
    try {
      await this.ensureModelsLoaded()
    } catch {
      // Status below will include the error.
    }
    return this.getModelStatus()
  }

  async getModelStatus(): Promise<ModelStatus> {
    const config = await this.getModelConfig()
    return {
      embeddingConfigured: Boolean(config.embeddingModelPath),
      llmConfigured: Boolean(config.llmModelPath),
      embeddingLoaded: Boolean(this.embeddingModelId),
      llmLoaded: Boolean(this.llmModelId),
      usingQvacEmbeddings: Boolean(this.embeddingModelId),
      usingQvacLlm: Boolean(this.llmModelId),
      lastError: this.lastModelError
    }
  }

  async getDashboardState(): Promise<DashboardState> {
    const workspace = await this.getState()
    const modelStatus = await this.getModelStatus()
    const readyDocuments = workspace.documents.filter((doc) => doc.status === 'ready').length
    const processingDocuments = workspace.documents.filter((doc) => doc.status === 'processing').length
    const erroredDocuments = workspace.documents.filter((doc) => doc.status === 'error').length

    return {
      workspaceName: workspace.name,
      documents: workspace.documents.length,
      chunks: workspace.chunks.length,
      readyDocuments,
      processingDocuments,
      erroredDocuments,
      updatedAt: workspace.updatedAt,
      outboundConnections: 0,
      modelStatus
    }
  }

  private async embedWithBestAvailable(text: string): Promise<number[]> {
    try {
      await this.ensureModelsLoaded()
      if (!this.embeddingModelId) return embedText(text)
      const qvac = await import('@qvac/sdk')
      const { embedding } = await qvac.embed({ modelId: this.embeddingModelId, text })
      return embedding
    } catch {
      return embedText(text)
    }
  }

  private async collectFiles(inputPaths: string[]): Promise<string[]> {
    const files: string[] = []
    for (const inputPath of inputPaths) {
      const info = await stat(inputPath)
      if (info.isDirectory()) {
        const children = await readdir(inputPath, { withFileTypes: true })
        const nested = children.map((entry) => path.join(inputPath, entry.name))
        files.push(...(await this.collectFiles(nested)))
      } else if (info.isFile()) {
        const ext = path.extname(inputPath).toLowerCase()
        if (SUPPORTED_EXTENSIONS.has(ext)) files.push(inputPath)
      }
    }
    return files
  }

  private async extractText(filePath: string): Promise<string> {
    const ext = path.extname(filePath).toLowerCase()
    if (ext === '.txt' || ext === '.md') return readFile(filePath, 'utf-8')

    if (ext === '.docx') {
      const mammoth = await import('mammoth')
      const output = await mammoth.extractRawText({ path: filePath })
      return output.value
    }

    if (ext === '.pdf') {
      const pdfParse = await import('pdf-parse')
      const buffer = await readFile(filePath)
      const parser = new pdfParse.PDFParse({ data: buffer })
      const result = await parser.getText()
      await parser.destroy()
      return result.text
    }

    return ''
  }

  async ingestFiles(filePaths: string[]): Promise<WorkspaceState> {
    const state = await this.readWorkspace()
    const byHash = new Map(state.documents.map((d) => [d.hash, d]))
    const files = await this.collectFiles(filePaths)

    for (const filePath of files) {
      const text = await this.extractText(filePath)
      if (!text.trim()) continue
      const hash = hashText(text)
      if (byHash.has(hash)) continue

      const doc: SourceDocument = {
        id: randomUUID(),
        path: filePath,
        name: path.basename(filePath),
        hash,
        status: 'processing',
        chunks: 0
      }
      state.documents.push(doc)

      const chunks = splitIntoChunks(text).map((chunk, index) => ({
        id: `${doc.id}-${index}`,
        documentId: doc.id,
        source: doc.name,
        page: 1,
        charOffset: chunk.charOffset,
        text: chunk.text,
        vector: [] as number[]
      }))

      for (const chunk of chunks) {
        chunk.vector = await this.embedWithBestAvailable(chunk.text)
      }

      state.chunks.push(...chunks)
      doc.chunks = chunks.length
      doc.status = 'ready'
    }

    await this.writeWorkspace(state)
    return state
  }

  async query(question: string, topK = 8): Promise<QueryResult> {
    if (isLikelyGreetingOrSmallTalk(question)) {
      return {
        answer:
          'Hello. I can help analyze your local document corpus. Ask a document-grounded question after ingesting files.',
        citations: [],
        confidence: 0
      }
    }

    const state = await this.readWorkspace()
    const queryVector = await this.embedWithBestAvailable(question)
    const ranked = state.chunks
      .map((chunk) => ({
        chunkId: chunk.id,
        source: chunk.source,
        page: chunk.page,
        score: cosineSimilarity(queryVector, chunk.vector),
        excerpt: chunk.text.slice(0, 220)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)

    const confidence = ranked.length ? Math.max(0, ranked[0].score) : 0
    let answer = buildAnswer(question, ranked)

    try {
      await this.ensureModelsLoaded()
      if (this.llmModelId) {
        const qvac = await import('@qvac/sdk')
        const context = ranked
          .slice(0, 10)
          .map((hit) => `[SOURCE: ${hit.source}, page ${hit.page}]\n${hit.excerpt}`)
          .join('\n\n')
        const prompt = `Use only the context below. If absent, say "Not found in corpus". Cite sources using [SOURCE: filename, page n].\n\nContext:\n${context}\n\nQuestion: ${question}`
        const run = qvac.completion({
          modelId: this.llmModelId,
          stream: false,
          history: [
            { role: 'system', content: 'You are a document analyst. Be precise and citation-grounded.' },
            { role: 'user', content: prompt }
          ]
        })
        const final = await run.final
        answer = final.contentText?.trim() || answer
      }
    } catch {
      // Fallback answer already prepared above.
    }

    return {
      answer,
      citations: ranked,
      confidence
    }
  }
}
