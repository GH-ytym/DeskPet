import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { fork } from 'node:child_process'
import {
  clientEnvironment,
  interfaces,
  joinTarget,
  localPlan,
  validPort,
} from '../scripts/launch-options.mjs'
import { packageWindows } from '../scripts/package-win.mjs'

test('source profiles follow the dev database while packaged Trial preserves a/b and explicit roots', () => {
  const plan = localPlan('--pair', { PORT: '4200' })
  assert.deepEqual(plan.args, [
    ['--profile=a', '--position=a'],
    ['--profile=b', '--position=b'],
  ])
  assert.equal(plan.address, 'ws://127.0.0.1:4200/world')
  const dev = clientEnvironment({}, false, plan.address)
  assert.equal(dev.DESKPET_DATA, resolve('.data', 'profiles'))
  assert.equal(
    clientEnvironment({ DATA_DIR: 'sandbox' }, false, plan.address).DESKPET_DATA,
    resolve('sandbox', 'profiles'),
  )
  const trial = clientEnvironment({ ELECTRON_RUN_AS_NODE: '1' }, true, plan.address)
  assert.equal(trial.DESKPET_DATA, undefined)
  assert.equal(trial.ELECTRON_RUN_AS_NODE, undefined)
  for (const packaged of [true, false]) {
    const env = clientEnvironment({ DESKPET_DATA: 'override' }, packaged, plan.address)
    assert.equal(env.DESKPET_DATA, 'override')
    assert.equal(env.DESKPET_MANAGED_PROFILE, '1')
    assert.equal(env.DESKPET_SERVER, plan.address)
  }
})

test('remote single and paired launches isolate endpoints and seat identities, even on loopback', () => {
  const pair = (address) => localPlan('--pair', { DESKPET_SERVER: address })
  const plan = pair('wss://Example.org:443/world')
  assert.deepEqual(plan, pair('wss://example.org/world'))
  assert.equal(plan.host, undefined)
  assert.equal(plan.port, undefined)
  assert.match(plan.args[0][0], /^--profile=remote-[0-9a-f]{16}-a$/)
  assert.deepEqual(
    plan.args.map((a) => a[1]),
    ['--position=a', '--position=b'],
  )
  const single = localPlan(undefined, { DESKPET_SERVER: plan.address })
  const ids = [
    ...plan.args,
    ...single.args,
    ...pair('wss://example.org:444/world').args,
    ...pair('ws://127.0.0.1:4186/world').args,
    ...localPlan('--pair', {}).args,
  ].map((a) => a[0])
  assert.equal(new Set(ids).size, ids.length)
  for (const input of [
    'bad url',
    'http://example.org',
    'ws://example.org/world',
    'wss://user:key@example.org/world',
  ])
    assert.throws(() => pair(input))
})

test('host selection only lists actual private IPv4 network interfaces', () => {
  const found = interfaces({
    home: [{ address: '192.168.0.3' }, { address: 'fe80::1' }],
    other: [{ address: '172.31.0.1' }, { address: '10.2.2.2', internal: true }],
    public: [{ address: '172.32.0.1' }, { address: '169.254.0.1' }, { address: '0.0.0.0' }],
  })
  assert.deepEqual(found, [
    { name: 'home', address: '192.168.0.3' },
    { name: 'other', address: '172.31.0.1' },
  ])
  for (const port of ['0', '65536', '-1', '1e3', '80/other', ' 80'])
    assert.throws(() => validPort(port))
})

test('joining an address normalizes its identity, separates servers, and never downgrades WSS', () => {
  const lan = joinTarget(' 10.0.0.5 ')
  assert.equal(lan.trusted, true)
  assert.equal(lan.address, 'ws://10.0.0.5:4186/world')
  assert.deepEqual(joinTarget('ws://10.0.0.5:4186/world'), lan)
  assert.notEqual(lan.profile, joinTarget('10.0.0.5:4187').profile)
  const tls = joinTarget('wss://Example.org:443/world')
  assert.equal(tls.address, 'wss://example.org/world')
  assert.equal(tls.trusted, false)
  assert.match(tls.profile, /^join-[a-f0-9]{16}$/)
  for (const address of [
    'ws://example.org/world',
    'ws://8.8.8.8/world',
    '127.0.0.1',
    '10.42.256.7',
    'http://192.168.0.3',
    '192.168.0.3:65536',
    'wss://user:key@example.org/world',
    'wss://example.org/world?key=oops',
    'wss://example.org/other',
    '192.168.0.3 & exit',
  ])
    assert.throws(() => joinTarget(address))
})

function tempDir(t) {
  const path = mkdtempSync(join(tmpdir(), 'deskpet-launch-'))
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 3 }))
  return path
}

test(
  'local service signals ownership only after binding and exits with its launcher',
  { timeout: 15000 },
  async (t) => {
    const data = tempDir(t)
    const probe = createServer()
    probe.listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const port = String(probe.address().port)
    probe.close()
    await once(probe, 'close')
    const child = fork('dist/server.cjs', [], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: port, DATA_DIR: data },
      silent: true,
    })
    t.after(() => {
      if (child.exitCode === null) child.kill()
    })
    const exit = once(child, 'exit')
    const [msg] = await Promise.race([once(child, 'message'), exit])
    assert.equal(msg, 'ready')
    const response = await fetch('http://127.0.0.1:' + port + '/health', {
      signal: AbortSignal.timeout(3000),
    })
    assert.equal(await response.text(), 'within-reach/1')
    child.disconnect()
    assert.equal((await exit)[0], 0)
  },
)

test('fresh Windows bundle keeps previous user files outside the archive and uses portable starters', (t) => {
  const parent = tempDir(t)
  const runtime = join(parent, 'fixture')
  mkdirSync(runtime)
  writeFileSync(join(runtime, 'electron.exe'), 'fixture')
  const previous = join(parent, 'DeskPet')
  mkdirSync(previous)
  writeFileSync(join(previous, '.env'), 'private')
  const base = packageWindows(parent, runtime)
  assert.equal(existsSync(join(base, '.env')), false)
  assert.deepEqual(
    readFileSync(join(base, 'DEVICE-CHECK.md')),
    readFileSync('docs/device-acceptance.md'),
  )
  for (const name of ['Trial', 'Join', 'Host']) {
    const cmd = readFileSync(join(base, name + '.cmd'), 'utf8')
    assert.match(cmd, /DeskPet\.exe launch\.mjs --(pair|join|host)\r\n/)
    assert.match(cmd, /setlocal DisableDelayedExpansion/)
  }
  const manifest = JSON.parse(readFileSync(join(parent, 'DeskPet.manifest.json'), 'utf8'))
  for (const file of [
    'launch.mjs',
    'launch-options.mjs',
    'server.cjs',
    'DeskPet.exe',
    'DEVICE-CHECK.md',
    'resources/app/dist/main.cjs',
    'resources/app/dist/stage.css',
  ]) {
    assert.match(manifest.find((e) => e.file === file).sha256, /^[a-f0-9]{64}$/)
  }
})
