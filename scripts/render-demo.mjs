import { Resvg } from '@resvg/resvg-js'
import { readdirSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync, linkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

function frame(index, title, note) {
  const leaf = `<path fill="#6a9e82" d="M0 0Q-48-8-42-57Q-2-45 0 0"/><path fill="#89b18d" d="M0 0Q-2-65 45-78Q56-17 0 0"/>`
  const hills = `<path d="M0 460Q110 355 270 412T604 414T971 399T1280 412V720H0Z" fill="#d6e7d9"/><path d="M0 481Q201 425 350 459T713 462T1017 448T1280 461V720H0Z" fill="#b9d7c4"/>
 <path d="M0 522Q310 497 647 527T1280 511V720H0Z" fill="#88af92"/>`
  const svg = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei" fill="#214f43">
 <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#fff8e9"/><stop offset="1" stop-color="#f8e9c9"/></linearGradient>
 <clipPath id="skyline"><rect x="80" y="264" width="1120" height="320" rx="32"/></clipPath></defs>
 <rect width="1280" height="720" fill="#faf5e9"/>
 <text x="84" y="78" font-size="29" font-weight="700">咫尺</text>
 <text x="166" y="76" letter-spacing="4" font-family="Georgia" font-size="17" font-weight="700">WITHIN REACH</text>
 <text x="1196" y="76" font-size="17" text-anchor="end" fill="#59776e">本机双窗口实录　/　桌角画面并排合成</text>
 <path d="M80 105H1200" stroke="#d7d8c9" stroke-width="2"/>
 <g text-anchor="middle">
 <text x="640" y="179" font-size="42" font-weight="700">${title}</text>
 <text x="640" y="228" font-size="21" fill="#62796e">${note}</text></g>
 <g clip-path="url(#skyline)">
 <rect width="1280" height="720" fill="url(#sky)"/>
 <circle cx="1038" cy="328" r="40" fill="#ffd68b"/>
 <path d="M895 361q3-16 36-16q14-32 46-9q38-5 48 25Z" fill="#fffbef"/>
 <path d="M218 384q18-29 60-19q15-46 68-14q23-6 33 11q30-5 52 22Z" fill="#fffdf6"/>
 ${hills}
 <g transform="translate(98 492) scale(.73)">${leaf}</g>
 <g transform="translate(1180 482) scale(-.85 .85)">${leaf}</g>
 <path d="M640 265V584" stroke="white" stroke-width="3" opacity=".9" stroke-dasharray="7 8"/>
 <text x="116" y="314" font-size="20" font-weight="700">小雨的桌角</text>
 <text x="1160" y="314" text-anchor="end" font-size="20" font-weight="700">阿禾的桌角</text>
 </g>
 ${['传球', '摸头', '分食', '等一等', '收下', '碰爪'].map((n, i) => `<g transform="translate(${112 + i * 180} 623)"><rect width="148" height="48" rx="24" fill="${index === i ? '#216954' : '#ecebde'}"/><text x="74" y="31" text-anchor="middle" font-size="18" font-weight="700" fill="${index === i ? '#ffffff' : '#65766c'}">0${i + 1}   ${n}</text></g>`).join('')}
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
