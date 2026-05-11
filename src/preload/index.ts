import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { ipcRenderer } from 'electron'
import type { DashboardState, ModelConfig, ModelStatus, QueryResult, WorkspaceState } from '../shared/darkroom'

// Custom APIs for renderer
const api = {
  getState: (): Promise<WorkspaceState> => ipcRenderer.invoke('darkroom:get-state'),
  getModelConfig: (): Promise<ModelConfig> => ipcRenderer.invoke('darkroom:get-model-config'),
  setModelConfig: (config: ModelConfig): Promise<ModelConfig> =>
    ipcRenderer.invoke('darkroom:set-model-config', config),
  getModelStatus: (): Promise<ModelStatus> => ipcRenderer.invoke('darkroom:get-model-status'),
  testModelLoad: (): Promise<ModelStatus> => ipcRenderer.invoke('darkroom:test-model-load'),
  getDashboard: (): Promise<DashboardState> => ipcRenderer.invoke('darkroom:get-dashboard'),
  pickModelFile: (): Promise<string> => ipcRenderer.invoke('darkroom:pick-model-file'),
  pickFiles: (): Promise<string[]> => ipcRenderer.invoke('darkroom:pick-files'),
  ingest: (filePaths: string[]): Promise<WorkspaceState> => ipcRenderer.invoke('darkroom:ingest', filePaths),
  query: (question: string): Promise<QueryResult> => ipcRenderer.invoke('darkroom:query', question)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
