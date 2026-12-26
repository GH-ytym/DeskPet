import { networkInterfaces } from 'node:os'
import { createInterface } from 'node:readline/promises'
import { localPlan } from './launch-options.mjs'
import { interfaces, starterPlan, startSession } from './launch-session.mjs'

const packaged = Boolean(process.env.ELECTRON_RUN_AS_NODE)
const electron = packaged ? process.execPath : (await import('electron')).default
const controller = new AbortController()
const stop = () => controller.abort()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.once('exit', stop)

async function connect(mode) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('仅在可信私网使用局域网模式（明文传输设备凭证）；跨网请使用团队的 WSS 地址。')
    if (mode === '--join') {
      const endpoint = await rl.question('输入主机地址或 WSS 地址：')
      return starterPlan({ mode: 'join', endpoint }, process.env, {})
    }
    const choices = interfaces(networkInterfaces())
    if (!choices.length)
      throw Error('未找到私网 IPv4，请连接可信家庭网络，或使用 Join.cmd 连接 WSS。')
    choices.forEach(({ name, address }, i) => console.log(i + 1 + '. ' + name + '  ' + address))
    const option = await rl.question('输入与对方同一网络的网卡序号，确认在该私网开启服务：')
    const address = choices[Number(option.trim()) - 1]?.address
    return starterPlan({ mode: 'host', address }, process.env, networkInterfaces())
  } finally {
    rl.close()
  }
}

let warning
function report(error) {
  if (!error || controller.signal.aborted || error === warning) return
  console.error('咫尺：' + error.message)
  process.exitCode = error.exitCode || 1
}

async function run() {
  const mode = process.argv[2]
  const plan = ['--host', '--join'].includes(mode)
    ? await connect(mode)
    : localPlan(mode, process.env)
  await startSession(plan, {
    exe: electron,
    cwd: process.cwd(),
    packaged,
    env: process.env,
    signal: controller.signal,
    onExit: report,
    onWarning(error) {
      report(error)
      warning = error
    },
  })
  if (mode === '--host') console.log('请让对方打开 Join.cmd 输入：' + plan.host + ':' + plan.port)
  console.log('请保留此窗口。在托盘右键退出所有本次启动的桌宠后，启动器会自动关闭。')
}
run().catch(report)
