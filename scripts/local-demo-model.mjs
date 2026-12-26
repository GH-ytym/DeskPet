// Opt-in only. Never use the user's running daemon, account, proxy or cloud keys.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

const model = 'qwen2.5:7b'
const host = '127.0.0.1'

// Supply just the OS paths and desktop runtime configuration needed by the
// recording/test processes. In particular, never inherit CARE_*, DESKPET_*,
// NODE_OPTIONS, ELECTRON_RUN_AS_NODE or any model provider credentials.
export function demoEnvironment() {
  const names = new Set([
    'PATH',
    'PATHEXT',
    'SYSTEMROOT',
    'WINDIR',
    'SYSTEMDRIVE',
    'COMSPEC',
    'HOME',
    'USERPROFILE',
    'HOMEDRIVE',
    'HOMEPATH',
    'USERNAME',
    'USERDOMAIN',
    'APPDATA',
    'LOCALAPPDATA',
    'PROGRAMDATA',
    'PROGRAMFILES',
    'PROGRAMFILES(X86)',
    'TEMP',
    'TMP',
    'TMPDIR',
    'LANG',
    'LC_ALL',
    'DISPLAY',
    'WAYLAND_DISPLAY',
    'XDG_RUNTIME_DIR',
    'CUDA_VISIBLE_DEVICES',
    'ROCR_VISIBLE_DEVICES',
  ])
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => names.has(k.toUpperCase())))
}

export async function startDemoModel() {
  const reserve = createServer().listen(0, host)
  await once(reserve, 'listening')
  const address = host + ':' + reserve.address().port
  await new Promise((done) => reserve.close(done))
  const origin = 'http://' + address
  const env = demoEnvironment()
  if (process.env.OLLAMA_MODELS) env.OLLAMA_MODELS = process.env.OLLAMA_MODELS
  const child = spawn('ollama', ['serve'], {
    env: { ...env, OLLAMA_HOST: address, OLLAMA_NO_CLOUD: '1' },
    stdio: 'ignore',
    windowsHide: true,
  })
  const exited = new Promise((done) => child.once('close', done))
  const alive = () => child.pid && child.exitCode === null && child.signalCode === null
  let warming = false
  async function keep(keep_alive) {
    const response = await fetch(origin + '/api/generate', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, keep_alive, stream: false }),
      signal: AbortSignal.timeout(keep_alive ? 60000 : 5000),
    })
    if (!response.ok || (await response.json()).error)
      throw Error('Could not preload the installed local model')
  }
  let closing
  async function shutdown() {
    if (warming && alive()) await keep(0).catch(() => {})
    if (alive()) child.kill()
    await Promise.race([exited, sleep(3000, undefined, { ref: false })])
    if (alive()) child.kill('SIGKILL')
  }
  const close = () => (closing ??= shutdown())
  try {
    await once(child, 'spawn')
    const until = Date.now() + 16000
    let models
    while (alive() && Date.now() < until) {
      await sleep(300)
      if (!alive()) break
      try {
        const response = await fetch(origin + '/api/tags', {
          redirect: 'error',
          signal: AbortSignal.timeout(1200),
        })
        if (response.ok) {
          models = (await response.json()).models
          break
        }
      } catch {
        // A new daemon can take a moment before its HTTP listener is ready.
      }
    }
    if (!alive() || !models?.some((m) => m.name === model))
      throw Error('Local qwen2.5:7b is required; no downloads performed')
    warming = true
    await keep('3m')
    if (!alive()) throw Error('Local Ollama stopped during warm-up')
    return {
      env: { CARE_MODEL: model, CARE_BASE_URL: origin + '/v1', CARE_API_KEY: 'local-test-only' },
      close,
    }
  } catch (error) {
    await close()
    throw error
  }
}
