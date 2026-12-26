// Desktop development plugin. No network access. All pictures are individual assets, not UI captures.
async function makeWindows() {
  const paints = (hex) => [
    {
      type: 'SOLID',
      color: {
        r: parseInt(hex.slice(1, 3), 16) / 255,
        g: parseInt(hex.slice(3, 5), 16) / 255,
        b: parseInt(hex.slice(5, 7), 16) / 255,
      },
    },
  ]
  const fonts = (await figma.listAvailableFontsAsync()).map((f) => f.fontName)
  const family = [
    'Microsoft YaHei UI',
    'Microsoft YaHei',
    'Noto Sans SC',
    'PingFang SC',
    'Source Han Sans CN',
  ].find((f) => fonts.some((n) => n.family === f))
  if (!family) throw new Error('请先安装思源黑体或 Noto Sans SC')
  const choices = fonts.filter((n) => n.family === family)
  const normal = choices.find((n) => n.style === 'Regular') || choices[0]
  const bold =
    choices.find((n) => n.style === 'Bold') ||
    choices.find((n) => /Medium|Semibold/.test(n.style)) ||
    normal
  await Promise.all([normal, bold].map((n) => figma.loadFontAsync(n)))
  const frames = []
  const left = figma.currentPage.children.reduce(
    (edge, n) => Math.max(edge, n.x + n.width + 64),
    figma.viewport.center.x - 536,
  )
  for (const screen of data.screens) {
    const root = figma.createFrame()
    root.name = screen.name
    root.resize(520, 450)
    root.x = left + (frames.length % 2) * 552
    root.y = figma.viewport.center.y - 470 + Math.floor(frames.length / 2) * 490
    root.cornerRadius = 20
    root.fills = paints(data.paper)
    frames.push(root)
    let scene
    const sections = new Map()
    for (const l of screen.layers) {
      if (l.w === 480 && l.h === 148 && !scene) {
        scene = figma.createFrame()
        root.appendChild(scene)
        scene.name = '窗边小窝'
        scene.resize(l.w, l.h)
        scene.x = l.x
        scene.y = l.y
        scene.cornerRadius = 13
        scene.clipsContent = true
      }
      const parent = scene && l.y >= 98 && l.y < 246 ? scene : root
      let node
      if (l.size) {
        node = figma.createText()
        node.fontName = l.bold ? bold : normal
        node.fontSize = l.size
        node.characters = l.name
        node.fills = paints(l.color)
      } else if (l.svg) {
        node = figma.createNodeFromSvg(
          l.svg
            .replace(/ (width|height)="18"/g, '')
            .replace('<svg ', '<svg width="' + l.w + '" height="' + l.h + '" '),
        )
      } else {
        node = figma.createRectangle()
        node.resize(l.w, l.h)
        node.cornerRadius = l.r || 0
        node.fills = l.img
          ? [
              {
                type: 'IMAGE',
                scaleMode: 'FILL',
                imageHash: figma.createImage(figma.base64Decode(data.assets[l.img])).hash,
              },
            ]
          : paints(l.color)
      }
      parent.appendChild(node)
      node.name = l.name
      node.x = l.x - (parent === root ? 0 : parent.x)
      node.y = l.y - (parent === root ? 0 : parent.y)
      if (parent !== root) continue
      const section =
        l.y < 48
          ? '品牌与连接状态'
          : l.y < 98
            ? '分页导航'
            : screen.pairing
              ? l.y < 168
                ? '档案与昵称'
                : '邀请与申请'
              : l.y < 296
                ? '专注与扑蝶'
                : l.y < 380
                  ? '互动入口'
                  : '底部操作'
      if (!sections.has(section)) sections.set(section, [])
      sections.get(section).push(node)
    }
    for (const [name, children] of sections) {
      const group = figma.group(children, root)
      group.name = name
    }
  }
  figma.currentPage.selection = frames
  figma.viewport.scrollAndZoomIntoView(frames)
}
makeWindows()
  .then(() => figma.closePlugin('已生成小窝和配对共四张可编辑设计稿'))
  .catch((e) => figma.closePlugin(String(e)))
