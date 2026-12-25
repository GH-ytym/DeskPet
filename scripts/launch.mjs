import { spawn } from 'node:child_process'
const packaged = Boolean(process.env.ELECTRON_RUN_AS_NODE)
const electron = packaged ? process.execPath : (await import('electron')).default
const children = new Set()
const paired = process.argv.includes('--pair')
const port = process.env.PORT || '4186'
const address = process.env.DESKPET_SERVER || 'ws://127.0.0.1:' + port + '/world'
const env = { ...process.env, DESKPET_SERVER: address }
delete env.ELECTRON_RUN_AS_NODE
let server
const stop = () => {
  for (const p of children) p.kill()
  server?.kill()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
if (!process.env.DESKPET_SERVER) {
  const health = 'http://127.0.0.1:' + port + '/health'
  const up = async () => {
    try {
      return (await (await fetch(health)).text()) === 'within-reach/1'
    } catch {
      return false
    }
  }
  if (!(await up())) {
    server = spawn(process.execPath, [packaged ? 'server.cjs' : 'dist/server.cjs'], {
      stdio: 'inherit',
      windowsHide: true,
    })
    for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 150))
    if (!(await up())) {
      stop()
      throw Error('本地服务未能启动')
    }
  }
}
for (const args of paired
  ? [
      ['--profile=a', '--position=a'],
      ['--profile=b', '--position=b'],
    ]
  : [[]]) {
  const p = spawn(electron, [...(packaged ? [] : ['.']), ...args], { stdio: 'inherit', env })
  children.add(p)
  p.once('exit', (code) => {
    children.delete(p)
    if (!children.size) server?.kill()
    if (code) process.exitCode = code
  })
}
