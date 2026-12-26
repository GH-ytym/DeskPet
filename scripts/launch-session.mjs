import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import {
  clientEnvironment,
  interfaces,
  joinTarget,
  localPlan,
  validPort,
} from './launch-options.mjs'

export { interfaces, validPort }

// Treat a renderer request as data, never as argv, a server plan or environment.
export function starterPlan(req, env, networks) {
  if (req && typeof req === 'object' && !Array.isArray(req) && Object.hasOwn(req, 'mode')) {
    const count = Object.keys(req).length
    if (req.mode === 'pair' && count === 1) return localPlan('--pair', { PORT: env.PORT })
    if (req.mode === 'host' && count === 2 && Object.hasOwn(req, 'address')) {
      const host = req.address
      if (!interfaces(networks).some(({ address }) => address === host))
        throw Error('未选择有效网卡，没有开启服务。')
      const port = validPort(env.PORT)
      return {
        host,
        port,
        trusted: true,
        address: 'ws://' + host + ':' + port + '/world',
        args: [['--profile=lan-host']],
      }
    }
    if (
      req.mode === 'join' &&
      count === 2 &&
      Object.hasOwn(req, 'endpoint') &&
      typeof req.endpoint === 'string'
    ) {
      const { address, trusted, profile } = joinTarget(req.endpoint)
      return { address, trusted, args: [['--profile=' + profile]] }
    }
  }
  throw Error('启动选项无效，请重新选择。')
}

const active = new Set()
const failure = (message, exitCode = 1) => Object.assign(Error(message), { exitCode })

// One owner per launcher. Separate OS processes also have to acquire the
// server database lock and bind the socket before we hand out client tokens.
export async function startSession(plan, options) {
  const { exe, cwd, packaged, env, onExit, onWarning, signal } = options
  const key = JSON.stringify([resolve(cwd), resolve(cwd, exe)])
  if (active.has(key)) throw Error('已经在启动或运行中，请勿重复打开。')
  if (!plan.args.length) throw Error('缺少桌宠档案。')
  const clientEnv = clientEnvironment(env, packaged, plan.address, cwd)
  const output = packaged && !env.ELECTRON_RUN_AS_NODE ? 'ignore' : 'inherit'
  const clients = new Set()
  active.add(key)
  return new Promise((complete, reject) => {
    let server, timer, firstError
    let started = false,
      stopped = false
    const stop = () => {
      if (stopped) return
      stopped = true
      active.delete(key)
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      for (const p of clients) p.kill()
      server?.kill()
    }
    const finish = (error) => {
      if (stopped) return
      stop()
      if (started) onExit(error)
      else reject(error || Error('未能打开桌宠窗口。'))
    }
    const abort = () => {
      if (started) stop()
      else finish(Error('已取消启动。'))
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })

    const openClients = () => {
      if (stopped) return
      clearTimeout(timer)
      let pending = plan.args.length
      const check = () => {
        if (stopped || pending) return
        if (!clients.size) return finish(firstError)
        if (!started) {
          started = true
          complete({ stop })
        }
      }
      for (const args of plan.args) {
        const argv = [...(packaged ? [] : ['.']), ...args]
        if (plan.trusted) argv.push('--trusted-lan')
        let child,
          spawned = false
        // Losing one Trial seat must not kill the other while it is saving.
        const ended = (code, reason) => {
          if (stopped || (child && !clients.delete(child))) return
          if (!spawned) pending--
          if (code) {
            const partial = clients.size || pending
            const hint = partial ? '另一窗口仍可使用，请从托盘退出后再重新启动。' : ''
            const error = failure('桌宠异常退出（' + reason + '）。' + hint, code)
            firstError ||= error
            if (partial) onWarning?.(error)
          }
          check()
        }
        try {
          child = spawn(exe, argv, { cwd, stdio: output, env: clientEnv })
          clients.add(child)
          child.once('spawn', () => {
            spawned = true
            pending--
            check()
          })
          child.once('error', (error) => ended(1, error.message))
          child.once('exit', (code, signal) => ended(code ?? 1, signal ?? code))
        } catch (error) {
          ended(1, error.message)
        }
      }
    }
    if (!plan.host) return openClients()

    const serverEnv = { ...env, HOST: plan.host, PORT: String(plan.port) }
    if (packaged) serverEnv.ELECTRON_RUN_AS_NODE = '1'
    for (const name of ['CARE_API_KEY', 'CARE_MODEL', 'CARE_BASE_URL']) delete serverEnv[name]
    try {
      server = spawn(
        packaged ? exe : process.execPath,
        [packaged ? 'server.cjs' : 'dist/server.cjs'],
        {
          cwd,
          env: serverEnv,
          stdio: ['ignore', output, output, 'ipc'],
          windowsHide: true,
        },
      )
    } catch (error) {
      return finish(error)
    }
    timer = setTimeout(() => finish(Error('启动服务超时，请检查数据库和端口。')), 10000)
    let ready = false
    server.once('error', finish)
    server.once('message', (msg) => {
      if (msg !== 'ready') return finish(Error('服务未就绪。'))
      ready = true
      openClients()
    })
    server.once('exit', (code) => {
      finish(
        !ready && code === 73
          ? failure('数据目录已被另一咫尺服务使用。请先从托盘退出原服务，更换端口无法解决。', 73)
          : failure('服务已退出，请检查数据库、网卡或端口 ' + plan.port + ' 是否被占用。'),
      )
    })
  })
}
