// One set of layer descriptors drives the offline proof and a Figma desktop development plugin.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const out = 'release/DeskPet-Window'
mkdirSync(out, { recursive: true })
const save = (file, data) => writeFileSync(out + '/' + file, data)
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './windowsill';export * from './meadow';export * from './art';export * from '../profile-guide'",
    resolveDir: 'apps/desktop/src/renderer',
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const { meadow, windowFrame, icon, profileGuide } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 606 } })
  const files = {}
  files.thread = readFileSync('apps/desktop/assets/atlas/thread.png').toString('base64')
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
      await paint('线团', 'data:image/png;base64,' + files.thread, 0, 2, 192, 192, true)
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
    faded = '#5d6d65',
    paper = '#fffefa',
    line = '#e8eae4',
    tint = '#f0f5f1'
  function screen(phase) {
    const day = phase === 'day'
    const pairing = phase === 'a' || phase === 'b'
    const activeTab = pairing ? 3 : 0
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
          .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '),
      )
    label('咫尺', 20, 10, 19)
    label('WITHIN REACH', 70, 17, 10, faded)
    label(
      day || pairing ? '●  待配对' : '●  已连接 · 左岸',
      day || pairing ? 398 : 374,
      15,
      12,
      green,
      false,
    )
    glyph('down', 475, 15, ink)
    box('分隔', 20, 80, 480, 1, 0, line)
    box('选中', 63 + 120 * activeTab, 78, 34, 3, 1.5, green)
    ;['小窝', '关怀', '生活手记', '连接'].forEach((t, i) => {
      const x = 53 + i * 120 - (i === 2 ? 13 : 0)
      glyph(['home', 'heart', 'book', 'link'][i], x, 53, i === activeTab ? green : faded)
      label(t, x + 24, 52, 13, i === activeTab ? green : faded, i === activeTab)
    })
    if (pairing) {
      const guide = profileGuide(phase, 'ws://127.0.0.1/world')
      const guest = guide.joinFirst
      const field = (name, x, y, w, value, muted = false) => {
        box(name + '边框', x, y, w, 36, 9, '#dce1d5')
        box(name, x + 1, y + 1, w - 2, 34, 8, '#ffffff')
        label(value, x + 11, y + 9, 14, muted ? faded : ink, false)
      }
      function action(text, y, primary) {
        const x = primary ? 388 : 404
        box(text + '按钮', x, y, 96, 36, 9, primary ? green : tint)
        label(text, x + 48 - text.length * 7, y + 9, 14, primary ? paper : green)
      }
      label('和伙伴配对', 20, 96, 16)
      label(guide.label, 432, 100, 12, faded, false)
      label('我的昵称', 20, 132, 13, faded, false)
      field('昵称', 80, 121, 348, guide.defaultName)
      label('保存昵称', 440, 132, 13, green)
      box('首选操作', 20, 171, 480, guest ? 92 : 68, 12, tint)
      label(guide.hint, 36, 185, 13, green)
      if (guest) label('也可以邀请伙伴', 20, 277, 13, ink, false)
      label('5 分钟有效，只发给信任的人。', guest ? 20 : 36, guest ? 299 : 207, 12, faded, false)
      action('生成邀请码', guest ? 277 : 187, !guest)
      field(
        '邀请码',
        guest ? 36 : 20,
        guest ? 211 : 251,
        guest ? 344 : 376,
        guest ? '8 位邀请码' : '粘贴 8 位邀请码',
        true,
      )
      action('申请加入', guest ? 211 : 251, guest)
      label('先核对昵称和校验词，再确认配对。', 20, guest ? 333 : 309, 12, faded, false)
      label('退出桌宠', 441, guest ? 333 : 309, 13, green)
      return { name: guest ? '04 · B 窗申请' : '03 · A 窗邀请', pairing, layers }
    }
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
    label(day ? '分你一半' : '和阿禾的小窝', 38, 136, 20)
    label(day ? '一只貂，两个家' : '未共享状态', 38, 168, 13, ink, false)
    box('扑蝶', 20, 256, 100, 32, 10, tint)
    glyph('flutter', 31, 263, green)
    label('一起扑蝶', 55, 263, 13, green)
    box('专注', 378, 256, 122, 32, 10, tint)
    glyph('moon', 390, 263, green)
    label('专注 25 分钟', 413, 263, 13, green)
    const count = day ? 2 : 3
    for (let i = 0; i < count; i++) {
      const w = 490 / count - 10,
        x = 20 + (w + 10) * i,
        u = x + (w - 102) / 2
      box('动作边框', x, 300, w, 74, 12, line)
      box('动作', x + 1, 301, w - 2, 72, 11, paper)
      glyph(['yam', 'heart', 'yarn'][i], u, 326, green, 22)
      label(
        (day ? ['试分红薯', '预览碰爪'] : ['分你一半', '刚好想你', '跨屏传球'])[i],
        u + 35,
        316,
        14,
      )
      label(
        (day ? ['本机试吃', '本机看星轨'] : ['送出大的那半', '双向点亮星轨', '向右传球 →'])[i],
        u + 35,
        339,
        12,
        faded,
        false,
      )
    }
    if (day) {
      box('邀请', 20, 389, 115, 34, 10, green)
      label('邀请或加入', 32, 396, 14, paper)
      glyph('arrow', 110, 397, paper)
      label('在头顶来回摸摸，连点三下转圈。', 307, 398, 12, faded, false)
    } else {
      label('窗台开花了', 28, 397, 14)
      label('近七天 · 点亮 5 盏灯', 113, 398, 13, faded, false)
      label('看手记', 421, 398, 13, green)
      glyph('arrow', 467, 398, green)
    }
    return { name: day ? '01 · 初见' : '02 · 窗台开花', layers }
  }
  const screens = ['day', 'night', 'a', 'b'].map(screen)
  async function board(filename, title, hint, panels) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="1140" height="606" font-family="Microsoft YaHei UI, sans-serif"><rect width="1140" height="606" fill="#eff3ef"/><text x="36" y="60" font-size="26" font-weight="bold" fill="' +
      ink +
      '">咫尺　/　' +
      title +
      '</text><text x="1104" y="58" text-anchor="end" font-size="14" fill="' +
      faded +
      '">' +
      hint +
      '</text><defs><clipPath id="window"><rect x="20" y="98" width="480" height="148" rx="13"/></clipPath></defs>' +
      panels
        .map(
          ({ layers }, i) =>
            '<g transform="translate(' +
            (34 + i * 552) +
            ' 94)"><rect width="520" height="450" rx="20" fill="' +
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
    save(filename + '.svg', svg)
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
    await page.screenshot({ path: out + '/' + filename + '.png' })
  }
  await board('window', '窗边小窝', '初见　→　七天里的灯光', screens.slice(0, 2))
  await board('pairing', '首次配对', 'A 窗邀请　→　B 窗申请', screens.slice(2))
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
