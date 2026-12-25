import { meadow } from './meadow'
import portrait from '../../assets/atlas/thread.png'

type CardStats = {
  sent: number
  received: number
  days: number
  phase: 'day' | 'dusk' | 'night'
}

const ink = '#244f45'
const red = '#b64b35'
const sans = '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif'
const serif = '"KaiTi", "STKaiti", "Microsoft YaHei", serif'

async function illustration(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

function drawFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#fff9e8'
  ctx.fillRect(0, 0, 1200, 800)
  ctx.save()
  ctx.beginPath()
  ctx.rect(12, 12, 1176, 776)
  ctx.rect(23, 23, 1154, 754)
  ctx.clip('evenodd')
  ctx.lineWidth = 26
  for (let x = -800; x < 1250; x += 54) {
    ctx.strokeStyle = ((x + 800) / 54) % 2 ? '#d87557' : '#518276'
    ctx.beginPath()
    ctx.moveTo(x, 800)
    ctx.lineTo(x + 800, 0)
    ctx.stroke()
  }
  ctx.restore()
  ctx.strokeStyle = '#ead7ab'
  ctx.strokeRect(30.5, 30.5, 1139, 739)

  // Small paw-and-thread mark, with the same soft ink as the dateless seal.
  ctx.save()
  ctx.translate(89, 88)
  ctx.rotate(-0.19)
  ctx.fillStyle = red
  ctx.fill(
    new Path2D('M-16 8C-15 3-10 4-7-3Q0-14 7-3C11 3 17 4 17 10Q17 19 6 16Q0 14-6 16Q-20 19-16 8'),
  )
  for (const [x, y] of [
    [-18, -4],
    [-7, -15],
    [7, -15],
    [18, -4],
  ]) {
    ctx.beginPath()
    ctx.ellipse(x, y, 4.5, 6.8, x / 32, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.restore()
  ctx.fillStyle = ink
  ctx.font = '700 40px ' + sans
  ctx.fillText('咫尺', 126, 103)
  ctx.font = 'bold 18px Georgia'
  ctx.fillText('W I T H I N   R E A C H', 226, 100)
  ctx.font = 'bold 24px ' + serif
  ctx.fillText('桌 角 来 信', 534, 99)
}

function postmark(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(1064, 116)
  ctx.rotate(0.17)
  ctx.fillStyle = '#fff9e8'
  ctx.beginPath()
  ctx.arc(0, 0, 64, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = ctx.fillStyle = red
  ctx.globalAlpha = 0.8
  ctx.lineWidth = 2.4
  for (const offset of [-15, 0, 15]) {
    ctx.stroke(new Path2D('M-192 ' + offset + 'q30-13 62 0t62 0'))
  }
  for (const r of [64, 58, 39]) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.textAlign = 'center'
  ctx.font = 'bold 13px Georgia'
  const letters = 'WITHIN REACH'
  for (let i = 0; i < letters.length; i++) {
    ctx.save()
    ctx.rotate((i - 5.5) * 0.21)
    ctx.fillText(letters[i], 0, -44)
    ctx.restore()
  }
  ctx.font = 'bold 13px ' + sans
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.rotate((1.5 - i) * 0.35)
    ctx.fillText('山谷邮局'[i], 0, 53)
    ctx.restore()
  }
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D('M-29 14L-9-13 0-2 10-17 30 14ZM-17 19H17M-14-7l5 2 4-3M4-8l6 3 5-5'))
  ctx.fill(new Path2D('M-4-17C-19-28-8-32-4-26C0-32 11-28-4-17'))
  ctx.restore()
}

function letter(
  ctx: CanvasRenderingContext2D,
  landscape: HTMLImageElement,
  atlas: HTMLImageElement,
) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(54, 142, 1092, 348, 18)
  ctx.clip()
  ctx.drawImage(landscape, 54, 142, 1092, 348)
  const tile = atlas.naturalWidth / 3
  ctx.save()
  ctx.translate(856, 488)
  ctx.scale(-1, 1)
  ctx.shadowColor = '#62472438'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 6
  ctx.drawImage(atlas, 0, tile * 2, tile, tile, -165, -330, 330, 330)
  ctx.restore()
  ctx.fillStyle = ink
  ctx.font = 'bold 62px ' + serif
  ctx.fillText('大的那一半，', 110, 273)
  ctx.fillText('留给你。', 110, 354)
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#dd8751'
  ctx.stroke(new Path2D('M118 376Q208 362 301 374Q261 375 231 383'))
  ctx.fillStyle = red
  ctx.fill(new Path2D('M328 381C301 367 318 355 324 366C331 349 347 361 328 381Z'))
  ctx.restore()
}

function memories(ctx: CanvasRenderingContext2D, stats: CardStats) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.fillStyle = '#805938'
  ctx.font = '600 21px ' + sans
  ctx.fillText('近 七 天 的 小 事', 600, 548)
  ctx.strokeStyle = '#d5be91'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 6])
  ctx.stroke(new Path2D('M75 540H490M710 540H1125M425 578v89M775 578v89'))
  ctx.setLineDash([])
  const records = [
    { label: '送出心意', n: stats.sent, unit: '份' },
    { label: '收到心意', n: stats.received, unit: '份' },
    { label: '有收发的日子', n: stats.days, unit: '天' },
  ]
  records.forEach(({ label, n, unit }, i) => {
    const x = 250 + 350 * i
    ctx.fillStyle = ink
    ctx.font = 'bold 66px "Times New Roman", serif'
    const value = String(n)
    const size = Math.min(ctx.measureText(value).width, 205)
    ctx.fillText(value, x - 14, 627, 205)
    ctx.font = '22px ' + sans
    ctx.fillText(unit, x + size / 2 + 8, 623)
    ctx.font = '600 23px ' + sans
    ctx.fillStyle = '#527165'
    ctx.fillText(label, x, 667)
  })
  ctx.fillStyle = red
  ctx.font = 'bold 26px ' + serif
  const line = stats.sent
    ? '我在这头掰开红薯，热气就飘到了你那头。'
    : stats.received
      ? '你留给我的那一半，到现在还热乎乎的。'
      : '不着急，红薯还在炉火里慢慢变甜。'
  ctx.fillText(line, 600, 735)
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.translate(600 + s * 291, 726)
    ctx.scale(s, 1)
    ctx.strokeStyle = ctx.fillStyle = '#65866e'
    ctx.stroke(new Path2D('M0 0q24 5 68-7'))
    ctx.fill(
      new Path2D(
        'M12 1Q12-14 1-12Q2-4 12 1M24 1Q34 21 45 5Q31 3 24 1M45-2Q40-15 27-14Q30-1 45-2M60-6Q80 0 80-15Q66-16 60-6',
      ),
    )
    ctx.restore()
  }
  ctx.restore()
}

export async function drawPostcard(stats: CardStats): Promise<Uint8Array> {
  if (
    ![stats.sent, stats.received, stats.days].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    stats.days > 7
  )
    throw Error('明信片数据无效')
  // Static SVG with explicit pixel size keeps the scene sharp independent of display DPI.
  const scenery = meadow(stats.phase)
    .replace('<svg ', '<svg width="1092" height="348" ')
    .replace(/<style>[\s\S]*?<\/style>/, '')
  const [landscape, atlas] = await Promise.all([
    illustration('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(scenery)),
    illustration(portrait),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 800
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('无法生成明信片')
  ctx.imageSmoothingQuality = 'high'
  drawFrame(ctx)
  letter(ctx, landscape, atlas)
  postmark(ctx)
  memories(ctx, stats)
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (image) => (image ? resolve(image) : reject(Error('明信片导出失败'))),
      'image/png',
    ),
  )
  // Only keep critical PNG chunks. The postcard does not carry app or device metadata.
  const bytes = new Uint8Array(await png.arrayBuffer())
  const view = new DataView(bytes.buffer)
  let offset = 8
  for (let start = 8; start < bytes.length;) {
    const length = view.getUint32(start) + 12
    if ((bytes[start + 4] & 32) === 0) {
      bytes.copyWithin(offset, start, start + length)
      offset += length
    }
    start += length
  }
  return bytes.slice(0, offset)
}
