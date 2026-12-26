import electron from 'electron'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import {
  mkdirSync,
  cpSync,
  writeFileSync,
  readFileSync,
  renameSync,
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  readdirSync,
  lstatSync,
} from 'node:fs'

const launchers = { Trial: 'pair', Host: 'host', Join: 'join' }

function command(mode) {
  return [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    'chcp 65001 >nul',
    'cd /d "%~dp0" || exit /b 1',
    'set "ELECTRON_RUN_AS_NODE=1"',
    'set "DESKPET_SERVER="',
    'set "DATA_DIR=%LOCALAPPDATA%\\WithinReach\\' +
      (mode === 'host' ? 'lan' : 'trial') +
      '-server"',
    'DeskPet.exe launch.mjs --' + mode,
    'if errorlevel 1 (',
    '  pause',
    '  exit /b 1',
    ')',
    '',
  ].join('\r\n')
}

function populate(base, runtime) {
  const app = join(base, 'resources/app')
  cpSync(runtime, base, { recursive: true })
  renameSync(join(base, 'electron.exe'), join(base, 'DeskPet.exe'))
  const { name, version, main } = JSON.parse(readFileSync('package.json', 'utf8'))
  mkdirSync(join(app, 'dist/starter'), { recursive: true })
  mkdirSync(join(app, 'dist/atlas'), { recursive: true })
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name, version, main }))
  // Explicit assets: do not carry over local databases, source maps or stale builds.
  const assets = [
    'index.html',
    'style.css',
    'panels.css',
    'stage.css',
    'moment-scene.css',
    'main.cjs',
    'preload.cjs',
    'renderer.js',
    'tray.png',
    'starter/index.html',
    'starter/style.css',
    'starter/main.js',
    'starter/preload.cjs',
    'atlas/props.png',
    'atlas/thread.png',
  ]
  for (const file of assets) copyFileSync(join('dist', file), join(app, 'dist', file))
  for (const module of ['three', 'ws'])
    copyFileSync('node_modules/' + module + '/LICENSE', join(base, 'LICENSE-' + module + '.txt'))
  copyFileSync('dist/server.cjs', join(base, 'server.cjs'))
  for (const file of ['launch.mjs', 'launch-options.mjs', 'launch-session.mjs'])
    copyFileSync('scripts/' + file, join(base, file))
  for (const [name, mode] of Object.entries(launchers))
    writeFileSync(join(base, name + '.cmd'), command(mode))
  copyFileSync('docs/windows-guide.md', join(base, 'START-HERE.md'))
  copyFileSync('docs/device-acceptance.md', join(base, 'DEVICE-CHECK.md'))
}

function manifest(base) {
  return readdirSync(base, { recursive: true })
    .sort()
    .flatMap((file) => {
      const path = join(base, file),
        stat = lstatSync(path)
      if (stat.isDirectory()) return []
      if (
        !stat.isFile() ||
        /(?:^|[\\/])(?:\.env(?:\..*)?|deskpet\.bin)$|\.(?:sqlite.*|log|pem|key)$/i.test(file)
      )
        throw Error('打包目录包含非发布文件：' + file)
      return [
        {
          file: file.replaceAll('\\', '/'),
          sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
        },
      ]
    })
}

export function packageWindows(output = 'release', runtime = dirname(electron)) {
  const parent = resolve(output)
  mkdirSync(parent, { recursive: true })
  const base = join(parent, 'DeskPet'),
    staging = mkdtempSync(join(parent, '.build-'))
  const draft = join(staging, 'DeskPet')
  const backup = join(parent, 'DeskPet.previous-' + basename(staging).slice(-6))
  try {
    populate(draft, runtime)
    const contents = manifest(draft)
    if (existsSync(base)) {
      renameSync(base, backup)
      console.log('旧目录保留在 ' + backup)
    }
    try {
      renameSync(draft, base)
    } catch (e) {
      if (existsSync(backup) && !existsSync(base)) renameSync(backup, base)
      throw e
    }
    writeFileSync(join(parent, 'DeskPet.manifest.json'), JSON.stringify(contents, null, 2))
    return base
  } finally {
    // Delete only the temporary tree created in this invocation.
    if (dirname(staging) === parent && basename(staging).startsWith('.build-'))
      rmSync(staging, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('请在 Windows x64 上运行')
  console.log('Windows 客户端生成于 ' + packageWindows())
}
