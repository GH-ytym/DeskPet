import test from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'

test(
  'one owner per DATA_DIR even on different ports, with automatic crash recovery',
  { timeout: 20000 },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'deskpet-instance-'))
    const bundle = join(root, 'server.cjs')
    const data = join(root, 'shared')
    const world = join(data, 'world.sqlite')
    const children = []
    t.after(async () => {
      for (const { child } of children)
        if (child.exitCode === null && child.signalCode === null) child.kill()
      await Promise.all(children.map(({ done }) => done))
      rmSync(root, { recursive: true, force: true, maxRetries: 3 })
    })
    await build({
      entryPoints: ['apps/server/src/main.ts'],
      outfile: bundle,
      bundle: true,
      platform: 'node',
    })

    // PORT=0 allocates a fresh port, so EADDRINUSE cannot mask a directory conflict.
    async function start(directory) {
      const child = fork(bundle, {
        execArgv: ['--require', './tests/network-clock.cjs'],
        env: { HOST: '127.0.0.1', PORT: '0', DATA_DIR: directory },
        windowsHide: true,
        silent: true,
      })
      const done = Promise.all([once(child, 'exit'), once(child.stderr, 'end')]).then(
        ([exit]) => exit,
      )
      const state = { child, port: 0, ready: false, errors: '', done }
      children.push(state)
      child.stdout.resume()
      child.stderr.setEncoding('utf8').on('data', (s) => {
        state.errors += s
      })
      const started = new Promise((resolve) => {
        child.on('message', (m) => {
          if (m === 'ready') state.ready = true
          if (m.port) state.port = m.port
          if (state.ready && state.port) resolve()
        })
      })
      await Promise.race([started, state.done])
      return state
    }
    function rejected(state) {
      assert.equal(state.child.exitCode, 73, state.errors)
      assert.equal(state.ready, false)
      assert.equal(state.port, 0)
      assert.match(state.errors, /此数据目录已有咫尺服务运行/)
    }
    async function healthy(state) {
      assert.ok(state.ready, state.errors)
      const response = await fetch('http://127.0.0.1:' + state.port + '/health', {
        signal: AbortSignal.timeout(3000),
      })
      assert.equal(await response.text(), 'within-reach/1')
    }
    function columns() {
      const db = new DatabaseSync(world, { readOnly: true })
      try {
        return db
          .prepare('PRAGMA table_info(receipts)')
          .all()
          .map((row) => row.name)
      } finally {
        db.close()
      }
    }

    // A losing server must not even migrate an old world file.
    mkdirSync(data)
    const legacy = new DatabaseSync(world)
    legacy.exec(
      'CREATE TABLE receipts(room TEXT, actor TEXT, command TEXT, digest TEXT, at INTEGER, PRIMARY KEY(room,actor,command))',
    )
    legacy.close()
    const original = columns()
    const held = new DatabaseSync(join(data, 'instance-lock.sqlite'))
    try {
      held.exec('BEGIN EXCLUSIVE')
      rejected(await start(data))
      assert.deepEqual(columns(), original)
    } finally {
      held.close()
    }

    const contenders = await Promise.all([start(data), start(data)])
    assert.equal(contenders.filter((s) => s.ready).length, 1)
    const owner = contenders.find((s) => s.ready)
    rejected(contenders.find((s) => !s.ready))
    await healthy(owner)
    assert.deepEqual(columns(), [...original, 'error', 'revision'])
    const independent = await start(join(root, 'another'))
    await healthy(independent)

    // Simulate a hard crash without running exit hooks. Never delete the lock file.
    owner.child.kill('SIGKILL')
    await owner.done
    const recovered = await start(data)
    await healthy(recovered)
    await healthy(independent)
    rejected(await start(data))
    recovered.child.disconnect()
    assert.equal((await recovered.done)[0], 0)
    await healthy(await start(data))
  },
)
