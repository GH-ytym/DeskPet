import { createHash } from 'node:crypto'
import { isIPv4 } from 'node:net'
import { resolve } from 'node:path'

const addressId = (endpoint) =>
  createHash('sha256').update(endpoint.href).digest('hex').slice(0, 16)

// Source and packaged launchers own different databases. Never let a dev run
// submit a Trial identity or interpret a fresh dev database as an unpair.
export function clientEnvironment(env, packaged, address, cwd = process.cwd()) {
  const client = { ...env, DESKPET_SERVER: address, DESKPET_MANAGED_PROFILE: '1' }
  delete client.ELECTRON_RUN_AS_NODE
  if (!packaged && !env.DESKPET_DATA)
    client.DESKPET_DATA = resolve(cwd, env.DATA_DIR || '.data', 'profiles')
  return client
}

export function localPlan(mode, env) {
  const remote = env.DESKPET_SERVER
  let host,
    port,
    address,
    prefix = ''
  if (remote) {
    if (!URL.canParse(remote)) throw Error('DESKPET_SERVER 地址无效。')
    const endpoint = new URL(remote)
    const local =
      endpoint.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
    if (
      (!local && endpoint.protocol !== 'wss:') ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      throw Error('请使用本机 WS 或无凭证的 WSS 地址；私网地址请使用 --join。')
    address = endpoint.href
    prefix = 'remote-' + addressId(endpoint)
  } else {
    host = '127.0.0.1'
    port = validPort(env.PORT)
    address = 'ws://' + host + ':' + port + '/world'
  }
  const args =
    mode === '--pair'
      ? ['a', 'b'].map((side) => [
          '--profile=' + (prefix ? prefix + '-' : '') + side,
          '--position=' + side,
        ])
      : [prefix ? ['--profile=' + prefix] : []]
  return { host, port, address, args }
}

export function privateAddress(ip) {
  return isIPv4(ip) && /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)
}

export function interfaces(networks) {
  return Object.entries(networks).flatMap(([name, entries]) =>
    (entries || [])
      .filter((e) => !e.internal && privateAddress(e.address))
      .map(({ address }) => ({ name, address })),
  )
}

export function validPort(value = '4186') {
  if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) throw Error('端口范围为 1–65535。')
  return Number(value)
}

// Join accepts a strict invitation endpoint, never a command line or a URL containing credentials.
export function joinTarget(input) {
  const text = input.trim()
  const lan = /^(?:ws:\/\/)?([0-9.]+)(?::(\d+))?(?:\/world)?$/.exec(text)
  let endpoint,
    trusted = false
  if (lan && privateAddress(lan[1])) {
    endpoint = new URL('ws://' + lan[1] + ':' + validPort(lan[2]) + '/world')
    trusted = true
  } else {
    if (!/^wss:\/\/[^/\\?#@\s]+\/world$/.test(text) || !URL.canParse(text))
      throw Error('请输入主机显示的私网 IPv4:端口，或 wss://域名/world。')
    endpoint = new URL(text)
    if (endpoint.port) validPort(endpoint.port)
  }
  const profile = 'join-' + addressId(endpoint)
  return { address: endpoint.href, trusted, profile }
}
