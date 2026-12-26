import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { build } from 'esbuild'
import { clientEnvironment, localPlan } from '../scripts/launch-options.mjs'

const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/main/startup.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
})
const { needsStarter, chooseStarter } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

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
