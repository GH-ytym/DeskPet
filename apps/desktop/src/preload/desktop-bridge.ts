import { contextBridge, ipcRenderer } from 'electron'
import type {
  Command,
  Initial,
  LocalState,
  ServerMessage,
  Draft,
} from '../../../../packages/protocol/messages'
const api = {
  init: (): Promise<Initial> => ipcRenderer.invoke('init'),
  start: () => ipcRenderer.send('go'),
  save: (s: LocalState): Promise<void> => ipcRenderer.invoke('save', s),
  submit: (a: Command) => ipcRenderer.send('command', a),
  events: (f: (msg: ServerMessage) => void) => ipcRenderer.on('world', (_, msg) => f(msg)),
  onPanel: (f: (v: string) => void) => ipcRenderer.on('panel', (_, v) => f(v)),
  visible: (f: (v: boolean) => void) => ipcRenderer.on('visible', (_, v) => f(v)),
  hit: (rects: number[][], lock: boolean) => ipcRenderer.send('hit', rects, lock),
  edit: (v: boolean) => ipcRenderer.send('edit', v),
  extract: (s: string): Promise<Draft | null> => ipcRenderer.invoke('extract', s),
  exportPostcard: (png: Uint8Array, room: string): Promise<boolean> =>
    ipcRenderer.invoke('export-postcard', png, room),
  exportDiary: (): Promise<boolean> => ipcRenderer.invoke('export-diary'),
  quit: () => ipcRenderer.send('quit'),
}
export type Bridge = typeof api
contextBridge.exposeInMainWorld('desk', api)
