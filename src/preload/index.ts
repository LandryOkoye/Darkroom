import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { ipcRenderer } from 'electron'
import type { QueryResult, WorkspaceState } from '../shared/darkroom'

// Custom APIs for renderer
const api = {
  getState: (): Promise<WorkspaceState> => ipcRenderer.invoke('darkroom:get-state'),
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
