// One set of layer descriptors drives the offline proof and a Figma desktop development plugin.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const out = 'release/DeskPet-Window'
mkdirSync(out, { recursive: true })
const save = (file, data) => writeFileSync(out + '/' + file, data)
const { outputFiles } = await build({
  stdin: {
    contents: "export * from './windowsill';export * from './meadow';export * from './art'",
    resolveDir: 'apps/desktop/src/renderer',
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const { meadow, windowFrame, icon } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 606 } })
  const files = {}
  for (const name of ['props', 'thread'])
    files[name] = readFileSync('apps/desktop/assets/atlas/' + name + '.png').toString('base64')
  const assets = await page.evaluate(
    async ({ files, views }) => {
      const output = {}
      async function paint(key, src, x, y, w, h, flip = false) {
        const img = new Image()
        img.src = src
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (flip) {
          ctx.translate(w, 0)
          ctx.scale(-1, 1)
        }
        const unit = x === null ? img.width : img.width / 3
        ctx.drawImage(
          img,
          (x || 0) * unit,
          y * unit,
          unit,
          x === null ? img.height : unit,
          0,
          0,
          w,
          h,
        )
        output[key] = canvas.toDataURL().split(',')[1]
      }
      for (const [key, name, x, y, flip] of [
        ['线团', 'thread', 0, 2, true],
        ['头像', 'thread', 0, 0],
        ['红薯', 'props', 2, 1],
        ['毛线球', 'props', 1, 0],
      ]) {
        await paint(key, 'data:image/png;base64,' + files[name], x, y, 192, 192, flip)
      }
      for (const [key, svg] of views)
        await paint(
          key,
          'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
          null,
          0,
          960,
          296,
        )
      return output
    },
    {
      files,
      views: ['day', 'night'].map((p) => [
        p,
        meadow(p, true).replace('<svg ', '<svg width="960" height="296" '),
      ]),
    },
  )
  const ink = '#253f36',
    green = '#186552',
    faded = '#596f66',
    paper = '#fffcf6'
  function screen(phase) {
    const day = phase === 'day'
    const layers = []
    const box = (name, x, y, w, h, r, color) => layers.push({ name, x, y, w, h, r, color })
    const label = (name, x, y, size, color = ink, bold = true) =>
      layers.push({ name, x, y, size, color, bold })
    const img = (name, x, y, w, h = w) => layers.push({ name, x, y, w, h, img: name })
    const vector = (name, x, y, w, h, svg) => layers.push({ name, x, y, w, h, svg })
    const glyph = (name, x, y, color, size = 17) =>
      vector(
        name,
        x,
        y,
        size,
        size,
        icon(name)
          .replace('currentColor', color)
          .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
          .replace('fill="none"', name === 'heart' ? 'fill="#ff9988"' : 'fill="none"'),
      )
    img('头像', 20, 6, 37)
    label('咫尺', 64, 10, 19)
    label('WITHIN REACH', 116, 17, 10, faded)
    box('连线状态', 365, 12, 98, 24, 12, '#e9f3e8')
    label(day ? '●  服务已连接' : '●  已连接 · 左岸', 374, 15, 12, green, false)
    glyph('down', 475, 15, ink)
    box('分段导航', 20, 49, 480, 36, 13, '#f2f0e6')
    box('选中', 23, 52, 116, 30, 11, green)
    ;['小窝', '关怀', '生活手记', '连接'].forEach((t, i) => {
      const x = 53 + i * 120 - (i === 2 ? 13 : 0)
      glyph(['home', 'heart', 'book', 'link'][i], x, 58, i ? faded : paper)
      label(t, x + 24, 57, 13, i ? faded : paper)
    })
    const days = day ? [0, 0, 0, 0, 0, 0, 0] : [1, 0, 1, 1, 1, 0, 1]
    img(phase, 20, 98, 480, 148)
    vector(
      '窗台与七日灯',
      20,
      98,
      480,
      148,
      windowFrame(phase, days.map(Boolean)).replaceAll('wr-', 'wr-' + phase + '-'),
    )
    img('线团', 305, 137, 101)
    glyph(day ? 'sun' : 'moon', 38, 117, '#905322', 15)
    label(day ? '晴日山谷' : '月光小径', 59, 116, 12, '#905322')
    label(day ? '分你一半' : '和阿禾的小窝', 38, 140, 21)
    label(day ? '一只貂，两个家' : '未共享状态', 38, 174, 13, faded, false)
    label(day ? '先和线团打个招呼' : '一起玩一会儿', 20, 265, 15)
    box('专注', 379, 256, 121, 30, 15, '#e5f0e5')
    glyph('moon', 390, 263, green)
    label('专注 25 分钟', 413, 262, 12, green)
    const count = day ? 2 : 3
    for (let i = 0; i < count; i++) {
      const w = 490 / count - 10,
        x = 20 + (w + 10) * i,
        u = x + (w - 128) / 2
      const color = ['#82431f', '#963f4a', '#235f4d'][i]
      box('动作', x, 296, w, 72, 16, ['#ffebd1', '#fce7e4', '#e2efdf'][i])
      box('贴纸', u, 310, 44, 44, 22, '#fffcf6')
      if (i === 1) glyph('heart', u + 9, 319, '#c45250', 26)
      else img(i ? '毛线球' : '红薯', u + 1, 311, 42)
      label(
        (day ? ['试分红薯', '预览碰爪'] : ['分你一半', '刚好想你', '跨屏传球'])[i],
        u + 51,
        313,
        14,
        color,
      )
      label(
        (day ? ['本机试吃', '本机看星轨'] : ['送出大的那半', '双向点亮星轨', '向右传球 →'])[i],
        u + 51,
        337,
        12,
        color,
        false,
      )
    }
    if (day) {
      box('邀请', 20, 386, 142, 42, 14, green)
      glyph('link', 34, 398, paper)
      label('邀请或加入', 58, 396, 14, paper)
      glyph('arrow', 136, 398, paper)
      label('摸摸脑袋，按住就能挪窝。', 342, 397, 12, faded, false)
    } else {
      box('七日回顾', 20, 382, 480, 50, 15, '#f3f2e7')
      glyph('spark', 34, 397, '#b7612a', 20)
      label('窗台开花了', 62, 397, 14)
      label('近七天 · 点亮 5 盏灯', 172, 398, 13, faded, false)
      label('看手记', 421, 398, 13, green)
      glyph('arrow', 467, 398, green)
    }
    return { name: day ? '01 · 初见' : '02 · 窗台开花', layers }
  }
  const screens = ['day', 'night'].map(screen)
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1140" height="606" font-family="Microsoft YaHei UI, sans-serif"><rect width="1140" height="606" fill="#eee9da"/><text x="36" y="60" font-size="26" font-weight="bold" fill="' +
    ink +
    '">咫尺　/　窗边小窝</text><text x="1104" y="58" text-anchor="end" font-size="14" fill="' +
    faded +
    '">初见　→　七天里的灯光</text><defs><clipPath id="window"><rect x="20" y="98" width="480" height="148" rx="18"/></clipPath></defs>' +
    screens
      .map(
        ({ layers }, i) =>
          '<g transform="translate(' +
          (34 + i * 552) +
          ' 94)"><rect width="520" height="450" rx="26" fill="' +
          paper +
          '"/>' +
          layers
            .map((l) => {
              if (l.size)
                return `<text x="${l.x}" y="${l.y + l.size}" font-weight="${l.bold ? 700 : 400}" font-size="${l.size}" fill="${l.color}">${l.name}</text>`
              if (l.img || l.svg)
                return (
                  '<g' +
                  (l.w === 480 ? ' clip-path="url(#window)"' : '') +
                  '>' +
                  (l.img
                    ? `<image x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" href="data:image/png;base64,${assets[l.img]}"/>`
                    : l.svg
                        .replace(/ (width|height)="18"/g, '')
                        .replace(
                          '<svg ',
                          `<svg x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" `,
                        )) +
                  '</g>'
                )
              return `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${l.r}" fill="${l.color}"/>`
            })
            .join('') +
          '</g>',
      )
      .join('') +
    '</svg>'
  save('window.svg', svg)
  await page.setContent('<body style="margin:0">' + svg + '</body>')
  await page.evaluate(async () => {
    await document.fonts.ready
    const ids = Array.from(document.querySelectorAll('[id]'), (n) => n.id)
    if (new Set(ids).size !== ids.length) throw Error('Duplicate SVG id')
    for (const text of document.querySelectorAll('text')) {
      const bounds = text.getBoundingClientRect()
      if (
        !bounds.width ||
        bounds.left < 0 ||
        bounds.right > innerWidth ||
        bounds.bottom > innerHeight
      )
        throw Error('Invalid text: ' + text.textContent)
    }
  })
  await page.screenshot({ path: out + '/window.png' })
  save(
    'manifest.json',
    JSON.stringify(
      {
        name: '咫尺 · 窗边小窝',
        id: 'deskpet-window-local',
        api: '1.0.0',
        main: 'code.js',
        editorType: ['figma'],
        documentAccess: 'dynamic-page',
        networkAccess: { allowedDomains: ['none'] },
      },
      null,
      2,
    ),
  )
  const guide = readFileSync('docs/interface.md', 'utf8')
  save(
    'START-HERE.md',
    guide
      .slice(guide.indexOf('## 窗边小窝'), guide.indexOf('## 操作与反馈'))
      .replace('[Windows 指南](windows-guide.md)', '体验包的 Windows 指南'),
  )
  save(
    'code.js',
    'const data=' +
      JSON.stringify({ screens, assets, paper }) +
      ';\n' +
      readFileSync('scripts/window-plugin.js', 'utf8'),
  )
} finally {
  await browser.close()
}
