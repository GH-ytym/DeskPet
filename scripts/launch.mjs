import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'
import { createInterface } from 'node:readline/promises'
import {
  clientEnvironment,
  interfaces,
  joinTarget,
  localPlan,
  validPort,
} from './launch-options.mjs'

const packaged = Boolean(process.env.ELECTRON_RUN_AS_NODE)
const electron = packaged ? process.execPath : (await import('electron')).default
const clients = new Set()
let server,
  stopping = false
function stop() {
  if (stopping) return
  stopping = true
  for (const p of clients) p.kill()
  server?.kill()
}
function fail(error, code = 1) {
  if (stopping) return
  console.error('咫尺：' + error.message)
  process.exitCode = code
  stop()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.once('exit', stop)

async function connect(mode) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('仅在可信私网使用局域网模式（明文传输设备凭证）；跨网请使用团队的 WSS 地址。')
    if (mode === '--join') {
      const target = joinTarget(await rl.question('输入主机地址或 WSS 地址：'))
      return { ...target, args: [['--profile=' + target.profile]] }
    }
    const choices = interfaces(networkInterfaces())
    if (!choices.length)
      throw Error('未找到私网 IPv4，请连接可信家庭网络，或使用 Join.cmd 连接 WSS。')
    choices.forEach(({ name, address }, i) => console.log(i + 1 + '. ' + name + '  ' + address))
    const option = await rl.question('输入与对方同一网络的网卡序号，确认在该私网开启服务：')
    const host = choices[Number(option.trim()) - 1]?.address
    if (!host) throw Error('未选择有效网卡，没有开启服务。')
    const port = validPort(process.env.PORT)
    return {
      host,
      port,
      trusted: true,
      address: 'ws://' + host + ':' + port + '/world',
      args: [['--profile=lan-host']],
    }
  } finally {
    rl.close()
  }
}

function startServer(host, port) {
  const env = { ...process.env, HOST: host, PORT: String(port) }
  for (const name of ['CARE_API_KEY', 'CARE_MODEL', 'CARE_BASE_URL']) delete env[name]
  // Wait for this specific child to bind. A different process on this port must never
  // receive a profile token, even if its /health happens to return the same value.
  server = spawn(process.execPath, [packaged ? 'server.cjs' : 'dist/server.cjs'], {
    env,
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    windowsHide: true,
  })
  return new Promise((resolve, reject) => {
    let ready = false
    const timer = setTimeout(() => reject(Error('启动服务超时，请检查数据库和端口。')), 10000)
    const finish = (error) => {
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    }
    server.once('error', finish)
    server.once('message', (msg) => {
      ready = msg === 'ready'
      finish(ready ? null : Error('服务未就绪。'))
    })
    server.once('exit', (code) => {
      const locked = !ready && code === 73
      const error = Error(
        locked
          ? '数据目录已被另一咫尺服务使用。请先从托盘退出原服务，更换端口无法解决。'
          : '服务已退出，请检查数据库、网卡或端口 ' + port + ' 是否被占用。',
      )
      finish(error)
      fail(error, locked ? 73 : 1)
    })
  })
}

async function run() {
  const mode = process.argv[2]
  const plan = ['--host', '--join'].includes(mode)
    ? await connect(mode)
    : localPlan(mode, process.env)
  if (stopping) return
  if (plan.host) await startServer(plan.host, plan.port)
  if (stopping) return
  if (mode === '--host') console.log('请让对方打开 Join.cmd 输入：' + plan.host + ':' + plan.port)
  console.log('请保留此窗口。在托盘右键退出所有本次启动的桌宠后，启动器会自动关闭。')
  const env = clientEnvironment(process.env, packaged, plan.address)
  for (const args of plan.args) {
    if (plan.trusted) args.push('--trusted-lan')
    const p = spawn(electron, [...(packaged ? [] : ['.']), ...args], { stdio: 'inherit', env })
    clients.add(p)
    // A failed Trial seat must not kill the other window while it is saving.
    // A server failure still takes the entire session down via fail() above.
    const ended = (code, reason) => {
      if (!clients.delete(p) || stopping) return
      if (code) {
        process.exitCode ||= code
        const hint = clients.size ? '另一窗口仍可使用，请从托盘退出后再重新启动。' : ''
        console.error('咫尺：桌宠异常退出（' + reason + '）。' + hint)
      }
      if (!clients.size) stop()
    }
    p.once('error', (error) => ended(1, error.message))
    p.once('exit', (code, signal) => ended(code ?? 1, signal ?? code))
  }
}
run().catch(fail)
