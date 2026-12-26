import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { build } from 'esbuild'
import { clientEnvironment, joinTarget, localPlan } from '../scripts/launch-options.mjs'

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './main/startup'; export * from './profile-guide'",
    resolveDir: 'apps/desktop/src',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
})
const { needsStarter, chooseStarter, profileGuide } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('profile hints prioritize complementary actions, not an assumed position or a profile digest', () => {
  const lan = joinTarget('192.168.1.10:4186')
  const host = profileGuide('lan-host', lan.address)
  const guest = profileGuide(lan.profile, lan.address)
  assert.notEqual(host.defaultName, guest.defaultName)
  assert.equal(host.joinFirst, false)
  assert.equal(guest.joinFirst, true)
  const remote = joinTarget('wss://example.invalid/world')
  const relay = profileGuide(remote.profile, remote.address)
  assert.equal(relay.label, '加密中继')
  assert.doesNotMatch(relay.hint, /主机/)
  const trial = localPlan('--pair', {})
  for (const [i, args] of trial.args.entries()) {
    const guide = profileGuide(args[0].slice('--profile='.length), trial.address)
    assert.equal(guide.joinFirst, i === 1)
    assert.equal(guide.defaultName, i === 0 ? '小雨' : '阿禾')
  }
  for (const item of [host, guest, relay])
    assert.doesNotMatch(JSON.stringify(item), /join-|192\.168|example\.invalid|左岸|右岸/)
})

test('only unconfigured packaged Windows launches offer a starter; clients never recurse', () => {
  assert.equal(needsStarter(true, 'win32', [], {}), true)
  assert.equal(needsStarter(false, 'win32', [], {}), false)
  assert.equal(needsStarter(true, 'darwin', [], {}), false)
  for (const arg of ['--profile=a', '--position=b', '--server=wss://test/world', '--trusted-lan'])
    assert.equal(needsStarter(true, 'win32', [arg], {}), false)
  const plan = localPlan('--pair', {})
  const env = clientEnvironment({ ELECTRON_RUN_AS_NODE: '1' }, true, plan.address)
  for (const args of [...plan.args, ['--profile=lan-host'], ['--profile=join-test'], []])
    assert.equal(needsStarter(true, 'win32', args, env), false)
  assert.equal(needsStarter(true, 'win32', [], { DESKPET_SERVER: plan.address }), false)
})

test('starter uses only the three adjacent launchers; Escape cancels and open failures surface', async () => {
  const dir = join('测试 & 空格', 'DeskPet')
  const exe = join(dir, 'DeskPet.exe')
  const calls = []
  for (const response of [0, 1, 2, 3, -1]) {
    await chooseStarter(
      exe,
      async (options) => {
        assert.equal(options.cancelId, 3)
        assert.equal(options.defaultId, 0)
        assert.deepEqual(options.buttons, ['本机双开', '创建主机', '加入', '取消'])
        return { response }
      },
      async (file) => {
        calls.push(file)
        return ''
      },
    )
  }
  assert.deepEqual(
    calls,
    ['Trial.cmd', 'Host.cmd', 'Join.cmd'].map((file) => join(dir, file)),
  )
  await assert.rejects(
    chooseStarter(
      exe,
      async () => ({ response: 0 }),
      async () => 'file not found',
    ),
    /Trial\.cmd/,
  )
})
