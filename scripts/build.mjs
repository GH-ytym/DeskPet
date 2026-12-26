import { build } from 'esbuild'
import { cpSync, copyFileSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
mkdirSync('dist/starter', { recursive: true })
const desktop = 'apps/desktop/src/'
const bundle = (file, out, platform = 'node', format = 'cjs') =>
  build({
    entryPoints: [file + '.ts'],
    bundle: true,
    platform,
    format,
    outfile: 'dist/' + out,
    external: ['electron'],
    target: 'es2022',
    loader: { '.glb': 'binary', '.png': 'dataurl' },
  })
await Promise.all([
  bundle('apps/server/src/main', 'server.cjs'),
  bundle(desktop + 'main/main', 'main.cjs'),
  bundle(desktop + 'starter/main', 'starter/main.js', 'browser', 'iife'),
  bundle(desktop + 'preload/starter-bridge', 'starter/preload.cjs'),
  bundle(desktop + 'preload/desktop-bridge', 'preload.cjs'),
  bundle(desktop + 'renderer/main', 'renderer.js', 'browser', 'iife'),
])
for (const filename of ['index.html', 'style.css', 'panels.css', 'stage.css', 'moment-scene.css'])
  copyFileSync(desktop + 'renderer/' + filename, 'dist/' + filename)
for (const filename of ['index.html', 'style.css'])
  copyFileSync(desktop + 'starter/' + filename, 'dist/starter/' + filename)
cpSync('apps/desktop/assets/atlas', 'dist/atlas', { recursive: true })
const img = readFileSync('apps/desktop/assets/thread.svg', 'utf8').replace(
  'class="closed"',
  'visibility="hidden"',
)
writeFileSync(
  'dist/tray.png',
  new Resvg(img, { fitTo: { mode: 'width', value: 48 } }).render().asPng(),
)
