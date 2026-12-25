import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, join, resolve } from 'node:path'
import {
  createReadStream,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { pathToFileURL } from 'node:url'

export async function archiveWindows(bundle, output) {
  if (process.platform !== 'win32') throw Error('请在 Windows 上运行')
  const path = resolve(output)
  if (!path.toLowerCase().endsWith('.zip')) throw Error('输出路径必须以 .zip 结尾')
  mkdirSync(dirname(path), { recursive: true })
  const temp = path + '.' + randomUUID() + '.partial'
  try {
    const script = readFileSync(new URL('./archive-win.ps1', import.meta.url), 'utf8')
    const proc = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      {
        stdio: 'inherit',
        windowsHide: true,
        env: { ...process.env, DESKPET_BUNDLE: resolve(bundle), DESKPET_ZIP: temp },
      },
    )
    if (proc.error) throw proc.error
    if (proc.status !== 0) throw Error('压缩或校验失败，请重新运行 npm run package:win。')
    const hash = createHash('sha256')
    for await (const block of createReadStream(temp)) hash.update(block)
    const checksum = hash.digest('hex') + '  ' + basename(path) + '\n'
    renameSync(temp, path)
    writeFileSync(path + '.sha256', checksum)
    console.log(path, checksum.trim())
  } finally {
    rmSync(temp, { force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv.find((s) => s.startsWith('--output='))?.slice(9)
  await archiveWindows('release', output || join('release', 'DeskPet-Windows-x64.zip'))
}
