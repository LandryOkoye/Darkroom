import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  DashboardState,
  ModelConfig,
  ModelStatus,
  QueryResult,
  WorkspaceState
} from '../shared/darkroom'

interface DarkroomAPI {
  getState: () => Promise<WorkspaceState>
  getModelConfig: () => Promise<ModelConfig>
  setModelConfig: (config: ModelConfig) => Promise<ModelConfig>
  getModelStatus: () => Promise<ModelStatus>
  testModelLoad: () => Promise<ModelStatus>
  getDashboard: () => Promise<DashboardState>
  pickModelFile: () => Promise<string>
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
