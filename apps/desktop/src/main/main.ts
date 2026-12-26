import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  safeStorage,
  screen,
  Tray,
  nativeImage,
} from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { WebSocket } from 'ws'
import type {
  Command,
  LocalState,
  ServerMessage,
  Initial,
} from '../../../../packages/protocol/messages'
import { writeFile } from 'node:fs/promises'
import { extract } from './model'
import { needsStarter } from './startup'
import { startWelcome } from './welcome'
import { profileGuide } from '../profile-guide'
const arg = (key: string) =>
  process.argv
    .find((s) => s.startsWith('--' + key + '='))
    ?.split('=')
    .slice(1)
    .join('=')
const profile = (arg('profile') || 'home').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || 'home'
const endpoint = arg('server') || process.env.DESKPET_SERVER || 'ws://127.0.0.1:4186/world'
const parsed = new URL(endpoint)
const guide = profileGuide(profile, endpoint)
if (
  !['ws:', 'wss:'].includes(parsed.protocol) ||
  parsed.username ||
  parsed.password ||
  parsed.hash ||
  parsed.search
)
  throw Error('需要 WS / WSS 服务地址')
if (
  parsed.protocol === 'ws:' &&
  !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) &&
  !process.argv.includes('--trusted-lan')
)
  throw Error('远程连接请使用 wss://，测试局域网需显式指定 --trusted-lan')
// Direct desktop launches must not reuse a bearer credential across endpoints.
const scoped =
  arg('server') || (process.env.DESKPET_SERVER && process.env.DESKPET_MANAGED_PROFILE !== '1')
const folder = resolve(
  process.env.DESKPET_DATA ||
    (app.isPackaged ? join(app.getPath('appData'), 'WithinReach') : '.data/profiles'),
  scoped ? 'server-' + createHash('sha256').update(parsed.href).digest('hex').slice(0, 16) : '.',
  profile,
)
const file = join(folder, 'deskpet.bin')
if (needsStarter(app.isPackaged, process.platform, process.argv.slice(1), process.env)) {
  const root = join(
    process.env.DESKPET_DATA || join(app.getPath('appData'), 'WithinReach'),
    'starter',
  )
  mkdirSync(root, { recursive: true })
  app.setPath('userData', root)
  if (!app.requestSingleInstanceLock()) app.quit()
  else
    app
      .whenReady()
      .then(startWelcome)
      .catch(() => {
        dialog.showErrorBox(
          '无法打开启动器',
          '请先完整解压体验包，再从同一目录运行 Trial.cmd、Host.cmd 或 Join.cmd。',
        )
        app.exit(1)
      })
} else {
  mkdirSync(folder, { recursive: true })
  app.setPath('userData', folder)
  if (!app.requestSingleInstanceLock()) {
    app.quit()
  } else {
    app
      .whenReady()
      .then(start)
      .catch(() => {
        dialog.showErrorBox(
          '咫尺无法启动',
          '无法读取本机加密档案或初始化桌面。请检查 Windows 用户、磁盘权限并备份原档案后重试。',
        )
        app.exit(1)
      })
  }
}
let win: BrowserWindow, tray: Tray, socket: WebSocket | undefined
let quitting = false,
  ready = false,
  retry = 0
let local: LocalState,
  token: string,
  room = '',
  sharing = '',
  lastMessage = 0
const transmit = (data: unknown) => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}
function publish(message: ServerMessage) {
  if (!win.isDestroyed()) win.webContents.send('world', message)
}
async function load() {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw Error('系统加密不可用，未写入明文')
  if (existsSync(file)) {
    const saved = JSON.parse((await safeStorage.decryptStringAsync(readFileSync(file))).result)
    if (
      !/^[a-f0-9]{64}$/.test(saved?.token) ||
      typeof saved.local?.name !== 'string' ||
      ![saved.local.memories, saved.local.events, saved.local.seen].every(Array.isArray)
    )
      throw Error('档案损坏')
    local = saved.local
    token = saved.token
  } else {
    token = randomBytes(32).toString('hex')
    local = {
      name: guide.defaultName,
      focus: false,
      share: false,
      memories: [],
      events: [],
      seen: [],
    }
    await save()
  }
}
async function save() {
  const data = await safeStorage.encryptStringAsync(JSON.stringify({ local, token }))
  writeFileSync(file + '.tmp', data)
  renameSync(file + '.tmp', file)
}
function updateMood() {
  if (!ready || !room) return
  const value =
    local.share && local.room === room
      ? powerMonitor.getSystemIdleTime() > 300
        ? 'away'
        : new Date().getHours() >= 19
          ? 'rest'
          : 'work'
      : ''
  if (sharing === value) return
  sharing = value
  transmit({ id: 'mood', kind: 'mood', value, room })
}
let arrange: (s: number) => void
function connect() {
  if (quitting) return
  const ws = (socket = new WebSocket(endpoint, { maxPayload: 1024 * 1024, handshakeTimeout: 7000 }))
  let reason = '连接中断，正在重试。请检查服务地址与网络。'
  ws.on('error', (err: NodeJS.ErrnoException) => {
    const code = err.code || ''
    if (['ENOTFOUND', 'EAI_AGAIN'].includes(code)) reason = '找不到主机，请核对域名或网络。'
    else if (/CERT|TLS|SSL/.test(code)) reason = '无法验证安全连接，请检查证书、域名与系统时间。'
    else if (code === 'ECONNREFUSED') reason = '主机未接受连接，请确认服务已启动、端口正确。'
    else if (/timed out/i.test(err.message) || code === 'ETIMEDOUT')
      reason = '连接超时，请检查网络与防火墙是否允许访问。'
    else if (/Unexpected server response/.test(err.message))
      reason = '服务未接受 WebSocket 连接，请核对 /world 路径与代理设置。'
    ws.terminate()
  })
  ws.on('open', () => {
    lastMessage = performance.now()
    transmit({ kind: 'hello', name: local.name, token })
  })
  const ping = () => {
    if (ready && socket === ws && ws.readyState === WebSocket.OPEN)
      transmit({ kind: 'ping', sent: performance.now() })
  }
  ws.on('message', (raw) => {
    if (ws !== socket) return
    let msg: ServerMessage
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      return ws.terminate()
    }
    lastMessage = performance.now()
    if (msg.type === 'pong') {
      msg.rtt = lastMessage - msg.sent
    }
    if (msg.type === 'sync') {
      if (msg.view) arrange(msg.view.side)
      const paired = msg.view?.room || ''
      if (room !== paired || !ready) {
        sharing = '?'
        retry = 0
        room = paired
        if (!ready) {
          for (const delay of [0, 250, 650]) setTimeout(ping, delay)
        }
        ready = true
        updateMood()
      }
    }
    publish(msg)
  })
  ws.on('close', (code) => {
    if (ws !== socket || quitting) return
    ready = false
    publish({
      type: 'offline',
      reason: code === 4001 ? '档案已在另一窗口打开，请退出重复实例。' : reason,
    })
    if (code === 4001) {
      publish({ type: 'note', text: '档案已在另一窗口打开' })
      return
    }
    setTimeout(connect, Math.min(12000, 500 * 2 ** Math.min(retry++, 5)))
  })
}
async function start() {
  await load()
  const size = () => screen.getPrimaryDisplay().workArea
  let side = arg('position') ?? (profile === 'b' ? 'left' : 'right')
  const rect = () => {
    const d = size(),
      width = Math.min(560, Math.floor(d.width / 2)),
      height = Math.min(680, d.height)
    const x =
      side === 'a'
        ? d.x + Math.floor(d.width / 2) - width
        : side === 'b'
          ? d.x + Math.floor(d.width / 2)
          : side === 'left'
            ? d.x
            : d.x + d.width - width
    return { x, y: d.y + d.height - height, width, height }
  }
  arrange = (s) => {
    const auto = arg('position')
    const desired =
      auto === 'a' || auto === 'b' ? (s === 0 ? 'a' : 'b') : auto || (s === 0 ? 'right' : 'left')
    if (side !== desired) {
      side = desired
      win.setBounds(rect())
    }
  }
  win = new BrowserWindow({
    ...rect(),
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.setIgnoreMouseEvents(true, { forward: true })
  let passive = true,
    editing = false,
    drag = false,
    hit: number[][] = []
  const ignore = (pass: boolean) => {
    if (pass !== passive) {
      passive = pass
      win.setIgnoreMouseEvents(pass, pass ? { forward: true } : {})
    }
  }
  const show = () => {
    win.showInactive()
    win.webContents.send('panel', 'home')
  }
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,' + readFileSync(join(__dirname, 'tray.png')).toString('base64'),
  )
  tray = new Tray(icon)
  const updateTrayTitle = () => tray.setToolTip('咫尺 · ' + guide.label + ' · ' + local.name)
  updateTrayTitle()
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '打开咫尺 · ' + guide.label, click: show },
      {
        label: '用键盘打开咫尺',
        click: () => {
          win.showInactive()
          win.webContents.send('panel', 'keyboard')
        },
      },
      { label: '专注 / 结束专注', click: () => win.webContents.send('panel', 'focus') },
      { label: '隐藏桌宠', click: () => win.hide() },
      { type: 'separator' },
      { label: '退出咫尺', click: () => app.quit() },
    ]),
  )
  tray.on('click', show)
  app.on('second-instance', show)
  screen.on('display-metrics-changed', () => win.setBounds(rect()))
  ipcMain.handle('init', (): Initial => ({
    local,
    endpoint,
    profile,
    ai: !!(process.env.CARE_API_KEY && process.env.CARE_MODEL),
  }))
  ipcMain.on('go', () => {
    if (!socket) connect()
    else if (socket.readyState === WebSocket.OPEN) socket.terminate()
  })
  let queue = Promise.resolve()
  ipcMain.handle('save', (_, value: LocalState) => {
    const job = queue.then(async () => {
      const prior = local
      local = value
      try {
        await save()
      } catch {
        local = prior
        throw Error('无法保存本机档案')
      }
      if (prior.name !== value.name) {
        updateTrayTitle()
        socket?.terminate()
      }
      updateMood()
    })
    queue = job.catch(() => {})
    return job
  })
  ipcMain.on('command', (_, a: Command) => {
    if (!ready || socket?.readyState !== WebSocket.OPEN) {
      publish({ type: 'reply', id: a.id, error: '连接断开，请稍后重试' })
      return
    }
    transmit(a)
  })
  ipcMain.on('hit', (_, zones: number[][], locked: boolean) => {
    hit = zones
    drag = locked
    if (locked) ignore(false)
  })
  ipcMain.on('edit', (_, active: boolean) => {
    if (editing !== active) {
      editing = active
      win.setFocusable(active)
      if (active) win.focus()
    }
  })
  ipcMain.on('quit', () => app.quit())
  ipcMain.handle('extract', async (_, text: string) => {
    try {
      return await extract(text)
    } catch {
      return null
    }
  })
  // Bound the bitmap before decoding; never accept a path or publish raw renderer bytes.
  ipcMain.handle('export-postcard', async (_, bytes: Uint8Array, scope: string) => {
    if (
      !(bytes instanceof Uint8Array) ||
      bytes.length < 32 ||
      bytes.length > 5_000_000 ||
      scope !== (local.room || '')
    )
      return false
    const png = Buffer.from(bytes)
    if (
      png.subarray(0, 16).toString('hex') !== '89504e470d0a1a0a0000000d49484452' ||
      png.readUInt32BE(16) !== 1200 ||
      png.readUInt32BE(20) !== 800
    )
      return false
    const image = nativeImage.createFromBuffer(png)
    if (image.isEmpty()) return false
    const result = await dialog.showSaveDialog(win, {
      title: '保存近七天的明信片',
      defaultPath: '咫尺-七日明信片.png',
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    })
    if (
      result.canceled ||
      !result.filePath ||
      !/\.png$/i.test(result.filePath) ||
      scope !== (local.room || '')
    )
      return false
    await writeFile(result.filePath, image.toPNG())
    return true
  })
  ipcMain.handle('export-diary', async () => {
    // Diary export uses only the main process's filtered local rows.
    const scope = local.room || ''
    const rows = local.events
      .filter((e) => e.room === scope)
      .map((e) => new Date(e.at).toLocaleString('zh-CN') + '　' + e.text)
    if (!rows.length) return false
    const result = await dialog.showSaveDialog(win, {
      title: '仅导出本次配对收发片段（不含备忘）',
      defaultPath: '咫尺-生活手记.txt',
      filters: [{ name: '纯文本', extensions: ['txt'] }],
    })
    if (result.canceled || !result.filePath || scope !== (local.room || '')) return false
    await writeFile(result.filePath, '\ufeff咫尺 · 生活手记\r\n' + rows.join('\r\n'), 'utf8')
    return true
  })
  setInterval(() => {
    if (win.isDestroyed() || !win.isVisible()) return
    const p = screen.getCursorScreenPoint(),
      b = win.getBounds(),
      x = p.x - b.x,
      y = p.y - b.y
    ignore(!drag && !hit.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b))
  }, 24)
  setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN && performance.now() - lastMessage > 14000)
      socket.terminate()
    if (ready) transmit({ kind: 'ping', sent: performance.now() })
  }, 3000)
  setInterval(() => {
    if (local.share) {
      sharing = '?'
      updateMood()
    }
  }, 30000)
  win.on('show', () => win.webContents.send('visible', true))
  win.on('hide', () => win.webContents.send('visible', false))
  powerMonitor.on('resume', () => {
    if (socket?.readyState === WebSocket.OPEN) socket.terminate()
  })
  win.once('ready-to-show', () => win.showInactive())
  win.loadFile(join(__dirname, 'index.html'))
  app.on('before-quit', (event) => {
    if (quitting) return
    event.preventDefault()
    quitting = true
    socket?.terminate()
    tray.destroy()
    void queue.finally(() => app.quit())
  })
}
