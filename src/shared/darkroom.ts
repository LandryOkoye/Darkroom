export type IngestStatus = 'pending' | 'processing' | 'ready' | 'error'

export interface SourceDocument {
  id: string
  path: string
  name: string
  hash: string
  status: IngestStatus
  chunks: number
}

export interface ChunkRecord {
  id: string
  documentId: string
  source: string
  page: number
  charOffset: number
  text: string
  vector: number[]
}

export interface WorkspaceState {
  name: string
  documents: SourceDocument[]
  chunks: ChunkRecord[]
  updatedAt: string
}

export interface QueryCitation {
  chunkId: string
  source: string
  page: number
  score: number
  excerpt: string
}

export interface QueryResult {
  answer: string
  citations: QueryCitation[]
  confidence: number
}

export interface ModelConfig {
  embeddingModelPath: string
  llmModelPath: string
}

export interface ModelStatus {
  embeddingConfigured: boolean
  llmConfigured: boolean
  embeddingLoaded: boolean
  llmLoaded: boolean
  usingQvacEmbeddings: boolean
  usingQvacLlm: boolean
  lastError: string | null
}

export interface DashboardState {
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
