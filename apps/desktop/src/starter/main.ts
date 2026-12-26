import type { StarterRequest } from './types'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const btn = (id: string) => el<HTMLButtonElement>(id)
const input = (id: string) => el<HTMLInputElement>(id)
const network = el<HTMLSelectElement>('network')
const trust = input('trust')
const endpoint = input('endpoint')
const address = input('address')
const error = el('error')
const status = el('status')
const pages = ['home', 'hosting', 'joining', 'ready'] as const
let loading = false
let launching = false
let revision = 0

function controls() {
  for (const id of ['pair', 'host', 'join', 'back']) btn(id).disabled = launching
  btn('refresh').disabled = launching || loading
  network.disabled = launching || loading || !network.options.length
  trust.disabled = network.disabled || !network.value
  btn('create').disabled = trust.disabled || !trust.checked
  endpoint.disabled = launching
  btn('connect').disabled = launching || !endpoint.value.trim()
}

function show(page: (typeof pages)[number]) {
  revision++
  loading = false
  for (const id of pages) el(id).hidden = page !== id
  btn('back').hidden = page === 'home' || page === 'ready'
  error.textContent = status.textContent = el('port').textContent = ''
  network.replaceChildren()
  trust.checked = false
  endpoint.value = ''
  controls()
  window.scrollTo(0, 0)
}

async function refresh() {
  // A slow enumeration must not populate the next page after Back or a later refresh.
  const current = ++revision
  loading = true
  network.replaceChildren()
  trust.checked = false
  error.textContent = ''
  el('port').textContent = '正在查找本机的私网地址…'
  controls()
  try {
    const { networks, port } = await window.starter.info()
    if (revision !== current) return
    for (const { name, address } of networks)
      network.add(new Option(name + ' · ' + address, address))
    el('port').textContent = networks.length
      ? '主机端口：' + port
      : '未找到私网 IPv4。请连接可信的家庭网络后刷新。'
  } catch {
    if (revision !== current) return
    el('port').textContent = ''
    error.textContent = '无法读取网卡，请检查网络后刷新。'
  } finally {
    if (revision === current) {
      loading = false
      controls()
      if (network.disabled) btn('refresh').focus()
      else network.focus()
    }
  }
}

async function launch(request: StarterRequest) {
  if (launching) return
  launching = true
  controls()
  error.textContent = ''
  status.textContent = '正在启动…'
  try {
    const result = await window.starter.launch(request)
    if (result.error) {
      error.textContent = result.error
    } else if (request.mode === 'host' && result.address) {
      address.value = result.address
      show('ready')
      btn('copy').focus()
    } else if (request.mode !== 'host') {
      // The main process closes this window after a successful pair or join.
      return
    } else {
      error.textContent = '没有收到主机地址，请检查启动状态。'
    }
  } catch {
    error.textContent = '启动失败，请检查服务状态后重试。'
  }
  launching = false
  status.textContent = ''
  controls()
}

btn('pair').onclick = () => launch({ mode: 'pair' })
btn('host').onclick = () => {
  show('hosting')
  void refresh()
}
btn('join').onclick = () => {
  show('joining')
  endpoint.focus()
}
btn('back').onclick = () => {
  const trigger = el('hosting').hidden ? 'join' : 'host'
  show('home')
  btn(trigger).focus()
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.isComposing && !btn('back').hidden) btn('back').click()
})
btn('refresh').onclick = refresh
network.onchange = () => {
  trust.checked = false
  error.textContent = ''
  controls()
}
trust.onchange = controls
endpoint.oninput = () => {
  error.textContent = ''
  controls()
}
el('hosting').onsubmit = (event) => {
  event.preventDefault()
  if (!btn('create').disabled) void launch({ mode: 'host', address: network.value })
}
el('joining').onsubmit = (event) => {
  event.preventDefault()
  if (!btn('connect').disabled) void launch({ mode: 'join', endpoint: endpoint.value.trim() })
}
btn('copy').onclick = async () => {
  btn('copy').disabled = true
  status.textContent = error.textContent = ''
  try {
    await window.starter.copy()
    status.textContent = '已复制主机地址。'
  } catch {
    address.select()
    error.textContent = '未能自动复制，按 Ctrl+C 复制已选中的地址。'
  } finally {
    btn('copy').disabled = false
  }
}
