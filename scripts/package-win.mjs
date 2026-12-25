import electron from 'electron'
import { dirname } from 'node:path'
import { mkdirSync, cpSync, writeFileSync, renameSync, copyFileSync } from 'node:fs'
if (process.platform !== 'win32') throw Error('请在 Windows 上运行')
const base = 'release/DeskPet',
  dest = base + '/resources/app'
mkdirSync(dest, { recursive: true })
cpSync(dirname(electron), base, { recursive: true })
renameSync(base + '/electron.exe', base + '/DeskPet.exe')
cpSync('dist', dest + '/dist', { recursive: true })
writeFileSync(
  dest + '/package.json',
  JSON.stringify({ name: 'within-reach', version: '0.1.0', main: 'dist/main.cjs' }),
)
copyFileSync('dist/server.cjs', base + '/server.cjs')
copyFileSync('scripts/launch.mjs', base + '/launch.mjs')
writeFileSync(
  base + '/Trial.cmd',
  '@echo off\r\ncd /d "%~dp0"\r\nset "ELECTRON_RUN_AS_NODE=1"\r\nset "DATA_DIR=%LOCALAPPDATA%\\WithinReach\\trial-server"\r\nset "DESKPET_SERVER="\r\nDeskPet.exe launch.mjs --pair\r\n',
)
copyFileSync('docs/windows-guide.md', base + '/START-HERE.md')
console.log('Windows 客户端生成于 ' + base)
