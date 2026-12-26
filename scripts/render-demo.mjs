import { Resvg } from '@resvg/resvg-js'
import { readdirSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync, linkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

function frame(index, title, note) {
  const svg = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei" fill="#193f36">
  <rect width="1280" height="720" fill="#f7f8f4"/>
  <text x="80" y="75" font-size="29" font-weight="700">咫尺</text>
  <text x="160" y="73" font-size="16" font-family="Segoe UI" letter-spacing="4">WITHIN REACH</text>
  <text x="1200" y="74" text-anchor="end" font-size="17" fill="#526e66">本机双窗口实录</text>
  <g text-anchor="middle">
    <text x="640" y="184" font-size="45" font-weight="700">${title}</text>
    <text x="640" y="234" font-size="22" fill="#526e66">${note}</text>
  </g>
  <rect x="80" y="290" width="1120" height="320" rx="26" fill="#e6eee9"/>
  <path d="M640 290V610" stroke="#abc8bc" stroke-width="2" stroke-dasharray="6 9"/>
  <g font-size="20" fill="#386354"><text x="116" y="343">小雨</text>
  <text x="1164" y="343" text-anchor="end">阿禾</text></g>
  <rect x="80" y="667" width="1120" height="4" rx="2" fill="#dce4de"/>
  <rect x="80" y="667" width="${(1120 * (index + 1)) / 6}" height="4" rx="2" fill="#31765d"/>
  </svg>`
  return new Resvg(svg).render().asPng()
}

export function renderDemo(dir) {
  const timeline = JSON.parse(readFileSync(join(dir, 'timeline.json')))
  const cues = [
    [0, '两块屏幕，只隔一颗球。', '小雨轻点毛线球，线团追着它跑到阿禾那边。'],
    [timeline.touch - 850, '摸摸它，替我打个招呼。', '这边的小窝空了，另一边的尾巴摇了起来。'],
    [timeline.focus + 1000, '大的那一半，留给你。', '阿禾只点一下，线团就会把热乎的那半带回去。'],
    [timeline.quiet - 180, '她还在忙。', '专注时，心意留在食盒里，不展开，也不催。'],
    [timeline.plate - 500, '等你有空，再一起吃。', '小雨结束专注，线团才把红薯推到她面前。'],
    [timeline.moment - 1900, '刚好，我也在想你。', '只有两人都点过心形，星星才会碰爪。'],
  ]
  const folder = mkdtempSync(join(dir, 'frames-'))
  const names = readdirSync(dir)
  const images = ['a', 'b'].map((s) =>
    names.filter((f) => f[0] === s && /^[ab]-\d{13}\.png$/.test(f)).sort(),
  )
  const stamp = (f) => Number(f.slice(2, -4)) - timeline.start
  for (const list of images) {
    if (!list.length || stamp(list[0]) > 100 || stamp(list.at(-1)) < 28000)
      throw Error('采集不足，无法导出')
    console.log(list.length, 'source frames')
  }
  for (const [i, [, title, note]] of cues.entries())
    writeFileSync(join(dir, 'scene' + i + '.png'), frame(i, title, note))
  const tracks = [0, 0]
  for (let i = 0; i < 900; i++) {
    const t = (i * 1000) / 30
    const save = (name, f) =>
      linkSync(join(dir, f), join(folder, name + String(i).padStart(4, '0') + '.png'))
    for (const [j, list] of images.entries()) {
      while (tracks[j] + 1 < list.length && stamp(list[tracks[j] + 1]) <= t) tracks[j]++
      save(j ? 'b' : 'a', list[tracks[j]])
    }
    save('matte', 'scene' + cues.findLastIndex(([at]) => at <= t) + '.png')
  }
  const out = resolve('release/DeskPet-demo.mp4')
  mkdirSync('release', { recursive: true })
  const ffmpeg = process.env.FFMPEG || 'ffmpeg'
  const result = spawnSync(
    ffmpeg,
    [
      '-y',
      '-loglevel',
      'error',
      ...['matte', 'a', 'b'].flatMap((track) => [
        '-framerate',
        '30',
        '-i',
        join(folder, track + '%04d.png'),
      ]),
      '-filter_complex',
      '[0:v][1:v]overlay=80:320:format=rgb[left];[left][2:v]overlay=640:320:format=rgb,format=yuv420p',
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-movflags',
      '+faststart',
      out,
    ],
    { windowsHide: true, stdio: 'inherit' },
  )
  if (result.status !== 0) throw result.error || Error('视频编码失败')
  console.log('Local demo:', out)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  renderDemo(resolve(process.argv[2]))
