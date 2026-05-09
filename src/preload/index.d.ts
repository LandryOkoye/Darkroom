import { ElectronAPI } from '@electron-toolkit/preload'
import type { QueryResult, WorkspaceState } from '../shared/darkroom'

interface DarkroomAPI {
  getState: () => Promise<WorkspaceState>
  pickFiles: () => Promise<string[]>
  ingest: (filePaths: string[]) => Promise<WorkspaceState>
  query: (question: string) => Promise<QueryResult>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: DarkroomAPI
  }
}
