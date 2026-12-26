import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { backdrop, renderTour } from './demo-tour.mjs'
import { renderDemo, renderReturn } from './render-demo.mjs'

const fps = 30

// Both screenshots are taken before an invitation is generated.
function pairing(dir) {
  const windows = ['pair-a', 'pair-b'].map((name, i) => {
    const image = readFileSync(join(dir, name + '.png')).toString('base64')
    return `<image href="data:image/png;base64,${image}" x="${80 + 560 * i}" y="100"
      width="560" height="600" preserveAspectRatio="xMidYMid meet"/>`
  })
  return new Resvg(`<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei" fill="#193f36">
    <rect width="1280" height="720" fill="#f7f8f4"/>
    <text x="80" y="75" font-size="29" font-weight="700">咫尺</text>
    <text x="160" y="73" font-size="16" font-family="Segoe UI" letter-spacing="4">WITHIN REACH</text>
    <text x="1200" y="74" text-anchor="end" font-size="23">A 窗生成邀请码，B 窗粘贴。核对校验词，再确认配对。</text>
    ${windows.join('')}
  </svg>`)
    .render()
    .asPng()
}

export function renderStory(dir) {
  const { play, story } = JSON.parse(readFileSync(join(dir, 'timeline.json'), 'utf8'))
  if (!story || !(story.elapsed > 0 && story.offered >= story.due && story.start >= story.offered))
    throw Error('缺少真实到期和模型提取时间线')
  const playFrames = Math.round(((play.end - play.start) * fps) / 1000)
  if (!Number.isSafeInteger(playFrames) || playFrames < 1) throw Error('缺少有效的桌角互动时间线')
  const folder = mkdtempSync(join(dir, 'story-'))
  const inputs = []
  const filters = []
  const tracks = []

  function clip(path, frames, still = false) {
    const i = tracks.length
    if (still) inputs.push('-loop', '1', '-framerate', String(fps), '-t', String(frames / fps))
    inputs.push('-i', path)
    filters.push(
      `[${i}:v]trim=end_frame=${frames},format=yuv420p,setsar=1,setpts=PTS-STARTPTS[s${i}]`,
    )
    tracks.push(`[s${i}]`)
  }

  function slide(name, seconds, title, note) {
    const path = join(folder, name + '.png')
    writeFileSync(path, backdrop(title, note, join(dir, name + '.png')))
    clip(path, seconds * fps, true)
  }

  // Keep the opening (3 s), live play and original two-window recording (30 s).
  // Cut on the same frame boundary as renderTour, before its three closing stills.
  // Encode in this capture's private directory. Never mix in an older edit
  // from release/ when a user re-renders a recording from the command line.
  renderDemo(dir, folder)
  renderTour(dir, folder)
  clip(join(folder, 'DeskPet-tour.mp4'), playFrames + 33 * fps)
  slide('selection', 3, '只选这一句。', '选中要交给本机模型的文字，再授权提取。')
  slide('candidate', 4, '先看看提取结果。', '本机运行的 Qwen2.5 7B 只提供候选信息。')
  slide('review', 4, '核对后，再保存。', '为方便演示，手动把提醒时间改到今天。')
  slide('suggestion', 5, '到点了，要送吗？', '已略去实际等待。你确认才送出，模型不会代发。')

  renderReturn(dir, folder)
  clip(join(folder, 'DeskPet-return.mp4'), 16 * fps)
  slide('postcard', 3, '把这一周寄给你。', '明信片只带七天的收发统计，备忘留在本机。')
  slide('starter', 3, '从这里开始。', '选「本机双开」，一个人也能体验两个桌角。')
  const pair = join(folder, 'pair.png')
  writeFileSync(pair, pairing(dir))
  clip(pair, 4 * fps, true)

  mkdirSync('release', { recursive: true })
  const output = resolve('release/DeskPet-story.mp4')
  filters.push(`${tracks.join('')}concat=n=${tracks.length}:v=1:a=0[out]`)
  const result = spawnSync(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      ...inputs,
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[out]',
      '-an',
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-movflags',
      '+faststart',
      output,
    ],
    { windowsHide: true, stdio: 'inherit' },
  )
  if (result.status !== 0) throw result.error || Error('无法导出关怀演示')
  console.log('Story:', output)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('用法：node scripts/render-story.mjs <本次录制目录>')
  renderStory(resolve(process.argv[2]))
}
