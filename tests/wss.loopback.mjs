// Optional local rehearsal, not a public relay or evidence of two-device latency.
// No OS trust-store modification. The certificate is scoped to this one Node child.
import { createServer } from 'node:tls'
import { connect } from 'node:net'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const dir = mkdtempSync(join(tmpdir(), 'deskpet-wss-'))
const cert = join(dir, 'localhost.crt')
const key = join(dir, 'localhost.key')
const host = '127.0.0.1'
const port = Number(process.env.TEST_PORT || 42187)
let relay
try {
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { windowsHide: true },
  )
  relay = createServer({ cert: readFileSync(cert), key: readFileSync(key) }, (socket) => {
    const upstream = connect({ host, port })
    socket.on('error', () => upstream.destroy())
    upstream.on('error', () => socket.destroy())
    socket.on('close', () => upstream.destroy())
    upstream.on('close', () => socket.destroy())
    socket.pipe(upstream).pipe(socket)
  })
  relay.listen(0, host)
  await once(relay, 'listening')
  const env = {
    ...process.env,
    NODE_EXTRA_CA_CERTS: cert,
    TEST_TLS_PORT: String(relay.address().port),
  }
  delete env.NODE_TLS_REJECT_UNAUTHORIZED
  const child = spawn(process.execPath, ['--test', 'tests/server.test.mjs'], {
    env,
    stdio: 'inherit',
    windowsHide: true,
  })
  const [result] = await once(child, 'exit')
  process.exitCode = result ?? 1
} finally {
  relay?.close()
  rmSync(dir, { recursive: true, force: true })
}
