import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  screen,
  shell,
  type IpcMainInvokeEvent,
} from 'electron'
import { dirname, join } from 'node:path'
import { networkInterfaces } from 'node:os'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  interfaces,
  starterPlan,
  startSession,
  validPort,
} from '../../../../scripts/launch-session.mjs'
import type { StarterRequest } from '../starter/types'
import { chooseStarter } from './startup'

// This process owns only the launcher. Each seat retains its own lock, tray and
// encrypted profile. Closing the host address card must not stop an active room.
export async function startWelcome() {
  const exe = process.execPath
  const page = join(__dirname, 'starter', 'index.html')
  const bridge = join(__dirname, 'starter', 'preload.cjs')
  if (![page, bridge, join(__dirname, 'starter', 'main.js')].every((file) => existsSync(file))) {
    await chooseStarter(exe, dialog.showMessageBox, shell.openPath)
    app.quit()
    return
  }
  const area = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    title: '咫尺 · Within Reach',
    backgroundColor: '#fffefa',
    icon: join(__dirname, 'tray.png'),
    useContentSize: true,
    width: Math.min(480, area.width - 20),
    height: Math.min(530, area.height - 52),
    show: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: bridge,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      partition: 'starter',
    },
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) =>
    callback(false),
  )
  const controller = new AbortController()
  let phase: 'idle' | 'starting' | 'running' = 'idle'
  let hostAddress = ''
  let warned: Error | undefined
  const check = (event: IpcMainInvokeEvent) => {
    if (
      win.isDestroyed() ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame ||
      event.senderFrame.url !== pathToFileURL(page).href
    )
      throw Error('无效的启动窗口')
  }
  ipcMain.handle('starter:info', (event) => {
    check(event)
    return { networks: interfaces(networkInterfaces()), port: validPort(process.env.PORT) }
  })
  ipcMain.handle('starter:copy', (event) => {
    check(event)
    if (!hostAddress) throw Error('尚未创建主机')
    clipboard.writeText(hostAddress)
  })
  ipcMain.handle('starter:launch', async (event, request: StarterRequest) => {
    check(event)
    if (phase !== 'idle') return { error: '已经在启动或运行中。' }
    phase = 'starting'
    try {
      const plan = starterPlan(
        request,
        process.env,
        request?.mode === 'host' ? networkInterfaces() : {},
      )
      const local = process.env.LOCALAPPDATA
      if (plan.host && !local) throw Error('找不到 Windows 本地数据目录。')
      const env = { ...process.env }
      if (plan.host && local)
        env.DATA_DIR = join(
          local,
          'WithinReach',
          request.mode === 'host' ? 'lan-server' : 'trial-server',
        )
      await startSession(plan, {
        exe,
        cwd: dirname(exe),
        packaged: true,
        env,
        signal: controller.signal,
        onWarning(error) {
          warned = error
          dialog.showErrorBox('咫尺', error.message)
        },
        onExit(error) {
          if (error && error !== warned) dialog.showErrorBox('咫尺', error.message)
          app.quit()
        },
      })
      phase = 'running'
      if (request.mode === 'host') {
        hostAddress = plan.host + ':' + plan.port
        return { address: hostAddress }
      }
      setImmediate(() => {
        if (!win.isDestroyed()) win.close()
      })
      return {}
    } catch (error) {
      phase = 'idle'
      return { error: error instanceof Error ? error.message : '启动失败，请检查地址和服务。' }
    }
  })
  // Unlike a normal Electron window, this window is disposable after launch.
  app.on('window-all-closed', () => {
    if (phase !== 'running') app.quit()
  })
  app.once('before-quit', () => controller.abort())
  app.on('second-instance', () => {
    if (!win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.show()
      return
    }
    void dialog
      .showMessageBox({
        title: '咫尺',
        message: '线团已经在桌角了',
        detail: '从系统托盘打开或退出桌宠。退出全部窗口后，可以切换启动方式。',
        buttons: hostAddress ? ['知道了', '复制主机地址'] : ['知道了'],
        cancelId: 0,
      })
      .then(({ response }) => {
        if (response === 1 && hostAddress) clipboard.writeText(hostAddress)
      })
  })
  await win.loadFile(page)
  win.show()
}
