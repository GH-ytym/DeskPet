// Isolated demo profiles only. Never capture the OS desktop or a pairing code.
import { setTimeout as wait } from 'node:timers/promises'
import { join, resolve } from 'node:path'
import {
  existsSync,
  readFileSync,
  readdirSync,
  linkSync,
  mkdtempSync,
  writeFileSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

export async function filmPlay(page) {
  const pet = page.locator('#pet')
  const state = (kind) => page.locator('#pet[data-play="' + kind + '"]').waitFor()
  const { x: left, y: top, width, height } = await pet.boundingBox()
  const x = left + width / 2,
    y = top + height / 2
  const { mouse } = page
  const time = {}
  await wait(400)
  time.start = Date.now()
  await wait(350)
  for (const dx of [-34, 34, -34, 34, -34]) {
    await mouse.move(x + dx, y - 20, { steps: 6 })
    await wait(155)
  }
  await state('snuggle')
  await wait(1690)
  time.lift = Date.now()
  await mouse.move(x, y - 24)
  await mouse.down()
  for (let i = 1; i <= 36; i++) {
    const angle = (Math.PI * i) / 36
    await mouse.move(x - 107 * Math.sin(angle) ** 2, y - 24 - 82 * Math.sin(angle * 0.63))
    await wait(32)
  }
  await wait(270)
  await mouse.up()
  await state('land')
  await wait(920)
  time.spin = Date.now()
  await mouse.click(x, y, { clickCount: 3, delay: 55 })
  await state('spin')
  await wait(1470)
  time.chase = Date.now()
  await pet.click({ button: 'right' })
  for (let i = 1; i <= 3; i++) {
    const wing = page.getByRole('button', { name: '扑第' + i + '只蝴蝶' })
    await wing.waitFor()
    await wait(370)
    if (i === 2) {
      const r = await wing.boundingBox()
      const u = r.x + r.width / 2,
        v = r.y + r.height / 2
      await mouse.move(u, v)
      await mouse.down()
      for (let j = 1; j <= 28; j++) {
        await mouse.move(u + ((99 - u) * j) / 28, v - 32 * Math.sin((j * Math.PI) / 24))
        await wait(32)
      }
      await mouse.up()
    } else await wing.click()
    await state('pounce')
    await mouse.move(1, 1)
  }
  await state('bloom')
  await wait(1440)
  time.end = Date.now()
  await page.locator('#meadow-game').click()
  return time
}

export async function filmJournal(page, dir) {
  const press = (id) => page.locator('[data-do="' + id + '"]').click()
  const snap = async (name) => {
    await page.mouse.move(1, 1)
    await wait(350)
    await page.screenshot({ path: join(dir, name + '.png'), omitBackground: true })
  }
  await page.locator('.moment-scene').waitFor({ state: 'hidden' })
  await page.click('#house')
  await page.locator('.sill [data-lit=true]').waitFor()
  await snap('home')
  await press('tab:1')
  await page.fill('#memory', '明天晚上八点一起去散步')
  await press('parse')
  await page.locator('#toast').waitFor({ state: 'hidden' })
  await snap('care')
  await press('save')
  await page.getByText('明天晚上八点一起去散步').waitFor()
  await press('period')
  await press('postcard')
  await page.locator('#postcard[open] img').waitFor()
  await page.locator('#toast').waitFor({ state: 'hidden' })
  await snap('postcard')
}
// Build a single continuous 30 fps edit. Reuse the previous capture on frames
// where Electron didn't repaint. All times below are from the same session.
export function backdrop(title, note, panel = '') {
  const heading = panel ? 346 : 173
  return new Resvg(`<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei" fill="#193f36">
  <rect width="1280" height="720" fill="#f7f8f4"/>
  <text x="80" y="75" font-size="29" font-weight="700">咫尺</text>
  <text x="160" y="73" font-size="16" font-family="Segoe UI" letter-spacing="4">WITHIN REACH</text>
  <g transform="translate(${panel ? 80 : 640} ${heading})" text-anchor="${panel ? 'start' : 'middle'}">
    <text font-size="45" font-weight="700">${title}</text>
    <text y="54" font-size="22" fill="#526e66">${note}</text>
  </g>
  ${panel ? `<image href="data:image/png;base64,${readFileSync(panel).toString('base64')}" x="650" y="20" width="560" height="680"/>` : '<text x="1200" y="74" text-anchor="end" font-size="17" fill="#526e66">桌角互动实录</text>'}
  </svg>`)
    .render()
    .asPng()
}
export function renderTour(dir, outputDir = 'release') {
  const { play } = JSON.parse(readFileSync(join(dir, 'timeline.json')))
  const sources = readdirSync(dir)
    .filter((name) => /^p-\d{13}\.png$/.test(name))
    .sort()
  const time = (name) => Number(name.slice(2, -4))
  if (
    !sources.length ||
    time(sources[0]) > play.start + 120 ||
    time(sources.at(-1)) < play.end - 500
  )
    throw Error('缺少桌角源帧')
  const folder = mkdtempSync(join(dir, 'tour-'))
  const file = (name) => join(folder, name + '.png')
  const slides = [
    ['home', '一只线团，两个家。', '和想念的人，在各自的桌角养同一只小貂。'],
    ['care', '明晚，一起去散步。', '写下约定，核对时间。确认后才提醒自己。'],
    ['postcard', '把这一周寄给你。', '七日明信片只带收发统计，私人的话留在本机。'],
  ]
  const starter = existsSync(join(dir, 'starter.png'))
  if (starter) slides.push(['starter', '打开咫尺。', '选「本机双开」，一个人也能体验两个桌角。'])
  for (const [name, title, note] of slides)
    writeFileSync(file(name), backdrop(title, note, join(dir, name + '.png')))
  const cues = [
    [play.start, '先和线团打个招呼。', '鼠标轻轻来回划，它会闭上眼睛，伸出两只爪子。'],
    [play.lift, '换个地方坐坐。', '拎起它，看看小脚。松开鼠标，轻轻落地。'],
    [play.spin, '连点三下。', '转个圈，再看你一眼。'],
    [play.chase, '陪它扑一会儿蝴蝶。', '右键叫来蝴蝶，拖动逗它，松手就扑。'],
  ]
  for (const [i, [, title, note]] of cues.entries())
    writeFileSync(file('text' + i), backdrop(title, note))
  let cursor = 0
  for (let i = 0; i < Math.round((play.end - play.start) * 0.03); i++) {
    const t = play.start + (i * 1000) / 30
    while (cursor + 1 < sources.length && time(sources[cursor + 1]) <= t) cursor++
    const num = String(i).padStart(4, '0')
    linkSync(join(dir, sources[cursor]), file('p' + num))
    linkSync(file('text' + cues.findLastIndex(([at]) => at <= t)), file('t' + num))
  }
  const output = resolve(outputDir, 'DeskPet-tour.mp4')
  const still = (name) => [
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    starter ? '3' : '3.8',
    '-i',
    file(name),
  ]
  const tracks = ['0:v', 'scene', '3:v', '4:v', '5:v']
  if (starter) tracks.push('6:v')
  const result = spawnSync(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      ...still('home'),
      '-framerate',
      '30',
      '-i',
      file('t%04d'),
      '-framerate',
      '30',
      '-i',
      file('p%04d'),
      '-i',
      resolve(outputDir, 'DeskPet-demo.mp4'),
      ...still('care'),
      ...still('postcard'),
      ...(starter ? still('starter') : []),
      '-filter_complex',
      '[2:v]format=rgba,scale=756:446:flags=lanczos[pet];[1:v][pet]overlay=262:242:format=rgb[scene];' +
        tracks
          .map((name, i) => '[' + name + ']format=yuv420p,setsar=1,setpts=PTS-STARTPTS[s' + i + ']')
          .join(';') +
        ';' +
        tracks.map((_, i) => '[s' + i + ']').join('') +
        'concat=n=' +
        tracks.length +
        ':v=1:a=0[out]',
      '-map',
      '[out]',
      '-an',
      '-r',
      '30',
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
  if (result.status !== 0) throw result.error || Error('无法导出完整演示')
  console.log('Tour:', output)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  renderTour(resolve(process.argv[2]))
