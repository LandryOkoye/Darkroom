import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { QueryResult, SourceDocument, WorkspaceState } from '../shared/darkroom'

const VECTOR_SIZE = 256
const CHUNK_SIZE = 1600
const CHUNK_OVERLAP = 100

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

export class DarkroomService {
  private readonly workspaceFile: string

  constructor(baseDir: string) {
    this.workspaceFile = path.join(baseDir, 'workspaces', 'default', 'index.json')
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

  async ingestFiles(filePaths: string[]): Promise<WorkspaceState> {
    const state = await this.readWorkspace()
    const byHash = new Map(state.documents.map((d) => [d.hash, d]))

    for (const filePath of filePaths) {
      const ext = path.extname(filePath).toLowerCase()
      if (!['.txt', '.md'].includes(ext)) continue

      const text = await readFile(filePath, 'utf-8')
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
        vector: embedText(chunk.text)
      }))

      state.chunks.push(...chunks)
      doc.chunks = chunks.length
      doc.status = 'ready'
    }

    await this.writeWorkspace(state)
    return state
  }

  async query(question: string, topK = 8): Promise<QueryResult> {
    const state = await this.readWorkspace()
    const queryVector = embedText(question)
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
    return {
      answer: buildAnswer(question, ranked),
      citations: ranked,
      confidence
    }
  }
}
