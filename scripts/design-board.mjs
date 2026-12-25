// Self-contained SVG handoff. Scene paths and component tokens stay vector;
// the two Electron reference captures deliberately remain bitmap layers.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/renderer/meadow.ts'],
  bundle: true,
  format: 'esm',
  write: false,
})
const { meadow } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const ink = '#253f36',
  green = '#186552',
  mute = '#596f66',
  paper = '#fffcf6'
const rect = (x, y, w, h, r, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const text = (x, y, content, size = 16, color = ink, weight = 400) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}">${content}</text>`
function shot(x, name) {
  const png = readFileSync(join('docs/screenshots', name + '.png')).toString('base64')
  return `<image id="capture-${name}" x="${x}" y="230" width="425" height="517" xlink:href="data:image/png;base64,${png}"/>`
}
function season(phase, label, time, i) {
  const art = meadow(phase)
    .replace(/^<svg[^>]*>/, '')
    .replace('</svg>', '')
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replaceAll('<use href=', '<use xlink:href=')
  return `<g id="landscape-${phase}" transform="translate(60 ${248 + i * 172})" clip-path="url(#banner)">
 ${art}${text(24, 49, time, 14, '#93551f', 600)}${text(24, 88, label, 26, ink, 700)}
 </g>`
}
const swatches = [
  [ink, '松针'],
  [green, '常青'],
  ['#ffedce', '烤杏'],
  ['#fbe4e1', '桃花'],
  ['#ddf0e7', '薄荷'],
  ['#ede9fa', '晚星'],
]
const board = `<svg width="1504" height="1060" viewBox="0 0 1504 1060" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" font-family="Microsoft YaHei UI, Microsoft YaHei, sans-serif">
<defs><clipPath id="banner">${rect(0, 0, 480, 148, 18, 'white')}</clipPath></defs>
${rect(0, 0, 1504, 1060, 0, '#f4efe4')}
<g id="title">${text(60, 70, '咫尺   /   WITHIN REACH', 34, green, 700)}
${text(60, 111, '住在两个人桌角的小兽。', 19, mute)}
${text(1170, 70, 'WINDOWS    ·    ' + version, 17, green, 600)}
${text(1170, 111, '桌角体验  /  界面与场景', 17, mute)}</g>
${rect(32, 155, 536, 618, 28, paper)}
${text(60, 208, '01   时段插画', 21, ink, 700)}
${text(363, 207, '480 × 148   /   SVG', 15, mute)}
${season('day', '晴日山谷', '06:00 – 17:00', 0)}
${season('dusk', '晚霞溪畔', '17:00 – 20:00', 1)}
${season('night', '月光小径', '20:00 – 06:00', 2)}
${rect(592, 155, 880, 618, 28, '#dfe8df')}
${text(622, 208, '02   小窝   /   一键分享', 21, ink, 700)}
${text(1058, 208, '03   手记   /   七日明信片', 21, ink, 700)}
${shot(602, 'paired') + shot(1037, 'postcard-preview')}
${rect(32, 798, 1440, 227, 28, paper)}
<g id="palette">${text(60, 850, '04   颜色与控件', 21, ink, 700)}
${swatches.map(([c, n], i) => `<g id="color-${i}" transform="translate(${60 + 113 * i} 875)">${rect(0, 0, 96, 54, 12, c)}${text(0, 81, n, 15, ink, 600)}${text(0, 106, c.toUpperCase(), 14, mute)}</g>`).join('')}</g>
<g id="component-states">
${text(800, 850, '桌角操作   /   8 px 间距 · 12–20 px 圆角', 16, mute, 600)}
${[
  ['#186552', '邀请或加入', '#fffdf6'],
  ['#edf4e9', '专注 25 分钟', green],
  ['#fce7dd', '刚好想你', '#963f4a'],
  ['#f9e9d9', '解除配对', '#ab4821'],
]
  .map(
    ([color, caption, fg], i) =>
      `<g id="action-${i}" transform="translate(${800 + 164 * i} 875)">${rect(0, 0, 144, 54, i === 1 ? 24 : 14, color)}${text(i === 1 ? 21 : 30, 34, caption, 17, fg, 600)}</g>`,
  )
  .join('')}
${['主操作', '定时操作', '双向心意', '二次确认'].map((label, i) => text(800 + i * 164, 977, label, 15, mute)).join('')}
</g></svg>`
mkdirSync('release', { recursive: true })
writeFileSync('release/DeskPet-UI.svg', board)
console.log('release/DeskPet-UI.svg')
