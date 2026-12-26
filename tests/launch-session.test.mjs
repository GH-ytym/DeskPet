import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { EventEmitter, once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { starterPlan, startSession } from '../scripts/launch-session.mjs'

const networks = {
  home: [{ address: '192.168.2.4' }, { address: '10.0.0.3', internal: true }],
  public: [{ address: '203.0.113.1' }],
}
const env = { PORT: '4290', DESKPET_SERVER: 'wss://not-a-trial.invalid/world' }
const pair = starterPlan({ mode: 'pair' }, env, networks)

test('GUI plans never take an arbitrary host, args, endpoint or profile from the renderer', () => {
  assert.equal(pair.address, 'ws://127.0.0.1:4290/world')
  const lan = { mode: 'host', address: '192.168.2.4' }
  assert.deepEqual(starterPlan(lan, env, networks), {
    host: lan.address,
    trusted: true,
    address: 'ws://192.168.2.4:4290/world',
    port: 4290,
    args: [['--profile=lan-host']],
  })
  assert.throws(() => starterPlan(lan, env, {}))
  for (const req of [
    null,
    [],
    'pair',
    { mode: 'other' },
    { mode: 'pair', args: [] },
    { ...lan, profile: 'x' },
    { ...lan, address: '10.0.0.3' },
    { ...lan, address: '203.0.113.1' },
    { mode: 'join', endpoint: 9 },
    { mode: 'join', endpoint: 'ws://example.org/world' },
    { mode: 'join', endpoint: '192.168.2.4', trusted: true },
  ])
    assert.throws(() => starterPlan(req, env, networks))
})

// Replace only child creation inside this test process. Real CLI and real server
// ownership are covered separately, including the occupied socket test below.
function fixture(t) {
  const workers = [],
    exits = [],
    warnings = []
  const spy = t.mock.method(childProcess, 'spawn', (exe, args, config) => {
    const child = Object.assign(new EventEmitter(), {
      exe,
      args,
      config,
      kills: 0,
      kill() {
        this.kills++
      },
    })
    workers.push(child)
    return child
  })
  syncBuiltinESMExports()
  const controller = new AbortController()
  t.after(() => {
    controller.abort()
    spy.mock.restore()
    syncBuiltinESMExports()
  })
  const options = {
    exe: resolve('test/DeskPet.exe'),
    cwd: resolve('test'),
    env: { DATA_DIR: 'data', CARE_API_KEY: 'fixture' },
    packaged: true,
    onExit: (error) => exits.push(error),
    onWarning: (error) => warnings.push(error),
    signal: controller.signal,
  }
  return { options, workers, exits, warnings }
}

test('packaged GUI waits for its server, rejects concurrent starts and preserves the other seat', async (t) => {
  const { options, workers, exits, warnings } = fixture(t)
  const launch = startSession(pair, options)
  await assert.rejects(startSession(pair, options), /重复/)
  assert.equal(workers.length, 1)
  const [server] = workers
  assert.equal(server.exe, options.exe)
  assert.deepEqual(server.args, ['server.cjs'])
  assert.equal(server.config.windowsHide, true)
  assert.equal(server.config.cwd, options.cwd)
  assert.deepEqual(server.config.env, {
    PORT: '4290',
    HOST: '127.0.0.1',
    DATA_DIR: 'data',
    ELECTRON_RUN_AS_NODE: '1',
  })
  server.emit('message', 'ready')
  const [, a, b] = workers
  for (const child of [a, b]) {
    assert.equal(child.config.env.ELECTRON_RUN_AS_NODE, undefined)
    assert.equal(child.config.env.DESKPET_SERVER, pair.address)
    assert.equal(child.config.env.DESKPET_MANAGED_PROFILE, '1')
    assert.equal(child.config.cwd, options.cwd)
  }
  a.emit('error', Error('spawn failed'))
  b.emit('spawn')
  const session = await launch
  assert.equal(warnings.length, 1)
  assert.equal(exits.length, 0)
  assert.equal(server.kills + b.kills, 0)
  b.emit('exit', 0)
  assert.equal(exits.length, 1)
  assert.match(exits[0].message, /spawn failed/)
  session.stop()
  assert.equal(server.kills, 1)
})

test('failed readiness and early cancellation release the guard without creating a client', async (t) => {
  const { options, workers, exits } = fixture(t)
  const bad = startSession(pair, options)
  workers[0].emit('message', 'wrong')
  await assert.rejects(bad, /未就绪/)
  const controller = new AbortController()
  const cancelled = startSession(pair, { ...options, signal: controller.signal })
  controller.abort()
  workers[1].emit('message', 'ready')
  await assert.rejects(cancelled, /取消/)
  assert.deepEqual(
    workers.map((worker) => worker.kills),
    [1, 1],
  )
  assert.deepEqual(exits, [])
})

test('join starts no server and appends the private flag only to LAN, even across restarts', async (t) => {
  const { options, workers, exits } = fixture(t)
  for (const endpoint of ['10.0.0.2', 'wss://example.org/world']) {
    const plan = starterPlan({ mode: 'join', endpoint }, env, networks)
    for (let n = 0; n < 2; n++) {
      const pending = startSession(plan, options)
      const child = workers.at(-1)
      assert.match(child.args[0], /^--profile=join-[0-9a-f]{16}$/)
      assert.deepEqual(child.args.slice(1), plan.trusted ? ['--trusted-lan'] : [])
      child.emit('spawn')
      const session = await pending
      if (n) child.emit('exit', 0)
      else session.stop()
    }
  }
  assert.equal(workers.length, 4)
  assert.deepEqual(exits, [undefined, undefined])
})

test('a real occupied port never becomes the session server', { timeout: 15000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'deskpet-occupied-'))
  const probe = createServer().listen(0, '127.0.0.1')
  t.after(() => {
    probe.close()
    rmSync(directory, { recursive: true, force: true, maxRetries: 3 })
  })
  await once(probe, 'listening')
  const port = String(probe.address().port)
  const plan = starterPlan({ mode: 'pair' }, { PORT: port }, {})
  await assert.rejects(
    startSession(plan, {
      exe: process.execPath,
      cwd: resolve('dist'),
      packaged: true,
      env: { DATA_DIR: directory },
      onExit: () => assert.fail('must reject before startup'),
    }),
    /端口/,
  )
  assert.ok(probe.listening)
})

test(
  'real IPC starts the local service before either probe client, then releases its port',
  { timeout: 15000 },
  async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'deskpet-owned-'))
    const probe = createServer().listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const port = probe.address().port
    probe.close()
    await once(probe, 'close')
    const controller = new AbortController()
    t.after(() => {
      controller.abort()
      probe.close()
      rmSync(directory, { recursive: true, force: true, maxRetries: 3 })
    })
    const plan = starterPlan({ mode: 'pair' }, { PORT: String(port) }, {})
    // Node probes replace just the two Electron UIs. The IPC, service, socket,
    // environment, cwd and child exits use the same path as a packaged session.
    plan.args = plan.args.map((args) => [
      '-e',
      `
    const env = process.env
    if (env.ELECTRON_RUN_AS_NODE || env.DESKPET_MANAGED_PROFILE !== '1') process.exit(2)
    if (!['--profile=a', '--profile=b'].includes(process.argv[1])) process.exit(3)
    fetch(env.DESKPET_SERVER.replace('ws:', 'http:').replace('/world', '/health'))
      .then((result) => result.text())
      .then((body) => process.exit(body === 'within-reach/1' ? 0 : 4))
      .catch(() => process.exit(5))
  `,
      '--',
      ...args,
    ])
    const { promise, resolve: exited } = Promise.withResolvers()
    await startSession(plan, {
      exe: process.execPath,
      cwd: resolve('dist'),
      packaged: true,
      env: { DATA_DIR: directory },
      signal: controller.signal,
      onExit: exited,
    })
    assert.equal(await promise, undefined)
    await t.waitFor(async () => {
      probe.listen(port, '127.0.0.1')
      await once(probe, 'listening')
    })
  },
)
