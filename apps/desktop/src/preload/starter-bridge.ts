import { contextBridge, ipcRenderer } from 'electron'
import type { StarterBridge } from '../starter/types'

const api: StarterBridge = {
  info: () => ipcRenderer.invoke('starter:info'),
  launch: (request) => ipcRenderer.invoke('starter:launch', request),
  copy: () => ipcRenderer.invoke('starter:copy'),
}
contextBridge.exposeInMainWorld('starter', api)
