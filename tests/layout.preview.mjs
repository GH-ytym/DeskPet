// Local DOM and hit-zone regression only. Use an existing dist build, not an Electron profile.
import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('.data', { recursive: true })
const dir = mkdtempSync(resolve('.data/layout-'))
const index = pathToFileURL(resolve('dist/index.html')).href
const results = []
console.log('Preview:', dir)

// Do not connect to any service or read real local, clipboard or model data.
function bridge() {
  const room = 'fixture-room'
  let events
  const memory = (id, text, minutes) => ({
    id,
    text,
    room,
    due: Date.now() + minutes * 60000,
    offered: minutes < 0,
    done: false,
    partnerCare: minutes < 0,
  })
  window.layout = {
    zones: [],
    actions: [],
    request(same = false) {
      events({
        type: 'request',
        name: same ? '北极星的邮递员' : '今天也要一起去海边看流星雨',
        request: 'local',
        checkWords: '清风 · 麦芽',
      })
    },
    offline() {
      events({ type: 'offline', reason: '主机未接受连接，请确认服务已启动、端口正确。' })
    },
    pair() {
      events({
        type: 'sync',
        now: Date.now(),
        view: {
          room,
          side: 0,
          partner: '今天也要一起去海边看流星雨',
          mood: 'work',
          wishEnabled: true,
          inbox: [],
          world: {
            rev: 0,
            pet: -0.39,
            ball: { x: -0.18, y: 0, vx: 0, vy: 0, at: 0 },
            trip: null,
            returnAt: 0,
            shares: [],
          },
        },
      })
      events({ type: 'pong', now: Date.now(), rtt: 28 })
    },
  }
  window.desk = {
    async init() {
      return {
        local: {
          name: '北极星的邮递员',
          focus: false,
          share: false,
          seen: [],
          memories: [
            memory('due', '明天上午的答辩，今晚记得为对方加油。', -5),
            memory('long', '整理下周的旅行清单，带上相机和明信片。'.repeat(6), 60),
            memory('word', 'WeekendWithYou'.repeat(12), 90),
            ...Array.from({ length: 5 }, (_, i) =>
              memory('note' + i, '整理第 ' + (i + 1) + ' 页旅行手帐', 120 + i),
            ),
          ],
          events: [0, 1, 2, 2, 5].map((days, i) => ({
            at: Date.now() - days * 86400000 - 3600000 - i * 60000,
            room,
            text: i % 2 ? '送出 · 星结好运' : '收到 · 大的那半红薯',
          })),
        },
        profile: 'join-0123456789abcdef',
        endpoint:
          window.innerWidth === 400 ? 'wss://example.invalid/world' : 'ws://192.168.0.1:4186/world',
        ai: true,
      }
    },
    events(fn) {
      events = fn
    },
    start() {
      events({ type: 'sync', view: null, now: Date.now() })
    },
    submit(a) {
      window.layout.actions.push(a.kind)
      if (a.kind === 'invite')
        events({ type: 'code', code: '12345678', until: Date.now() + 300000 })
      events({ type: 'reply', id: a.id })
    },
    hit(rects) {
      window.layout.zones = rects
    },
    async save() {},
    onPanel() {},
    visible() {},
    edit() {},
    quit() {},
    async extract() {
      return null
    },
    async exportDiary() {
      return false
    },
    async exportPostcard() {
      return false
    },
  }
}

function inspect() {
  const panel = document.querySelector('#panel'),
    body = document.querySelector('#body')
  const toolbar = document.querySelector('#toolbar')
  const modal = document.querySelector('dialog[open]')
  const rect = (el) => el.getBoundingClientRect()
  const issues = []
  const checkX = (name, el) => {
    if (!el.getClientRects().length) return
    const r = rect(el)
    if (r.left < -1 || r.right > innerWidth + 1) issues.push(name + ' outside viewport')
    if (el.scrollWidth > el.clientWidth + 1)
      issues.push(name + ' overflow +' + (el.scrollWidth - el.clientWidth) + 'px')
  }
  checkX('toolbar', toolbar)
  if (modal) {
    checkX('postcard', modal)
    if (rect(modal).top < rect(panel).top - 1 || rect(modal).bottom > rect(panel).bottom + 1)
      issues.push('postcard exceeds panel')
  }
  if (rect(toolbar).bottom > innerHeight + 1) issues.push('toolbar outside viewport')
  // Deliberately ellipsized labels are allowed; slicing off both ends is not.
  const share = document.querySelector('#share')
  for (const child of share.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(child)
    const text = range.getBoundingClientRect()
    if (
      getComputedStyle(share).textOverflow !== 'ellipsis' &&
      (text.left < rect(share).left - 1 || text.right > rect(share).right + 1)
    )
      issues.push('share label clipped')
  }
  if (!panel.hidden) {
    checkX('panel', panel)
    checkX('body', body)
    checkX('nav', document.querySelector('nav'))
    const code = body.querySelector('.code')
    if (code) {
      const range = document.createRange()
      range.selectNodeContents(code)
      const centers = [...range.getClientRects()]
        .filter((r) => r.width)
        .map((r) => r.top + r.height / 2)
      if (Math.max(...centers) - Math.min(...centers) > 6) issues.push('invite code wraps')
    }
    if (rect(panel).top < 0 || rect(panel).bottom > rect(document.querySelector('#stage')).top + 1)
      issues.push('panel overlaps stage or top edge')
    if (
      body.scrollHeight > body.clientHeight + 1 &&
      !['auto', 'scroll'].includes(getComputedStyle(body).overflowY)
    )
      issues.push('body cannot scroll vertically')
  }
  const bounds = rect(body)
  let controls = 0
  for (const el of document.querySelectorAll(
    '#panel :is(button,input,textarea,summary),#toolbar button,#pet,#ball',
  )) {
    if (!el.getClientRects().length || el.disabled) continue
    if (modal && !modal.contains(el)) continue
    if (el.closest('details:not([open])') && !el.closest('summary')) continue
    if (body.contains(el)) {
      body.scrollTop += rect(el).top - bounds.top - (body.clientHeight - rect(el).height) / 2
    }
    const r = rect(el),
      x = r.left + r.width / 2,
      y = r.top + r.height / 2
    const id = el.id || el.dataset.do || el.tagName
    const host = body.contains(el) ? body : panel.contains(el) ? panel : null
    if (host && (r.left < rect(host).left - 1 || r.right > rect(host).left + host.clientWidth + 1))
      issues.push(id + ' clipped horizontally')
    if (!el.contains(document.elementFromPoint(x, y)))
      issues.push(id + ' cannot receive pointer at center')
    if (!window.layout.zones.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b))
      issues.push(id + ' outside hit zones')
    controls++
  }
  body.scrollTop = body.scrollHeight
  const scroll = body.scrollTop
  if (!panel.hidden) {
    if (Math.abs(body.clientHeight + scroll - body.scrollHeight) > 1)
      issues.push('unreachable scroll bottom')
    const end = body.lastElementChild
    if (end && rect(end).bottom > rect(panel).bottom + 1)
      issues.push('last content clipped at bottom')
  }
  body.scrollTop = 0
  if (panel.scrollTop || window.scrollY || document.body.scrollTop)
    issues.push('unexpected scroll outside #body')
  return { issues: [...new Set(issues)], controls, scroll, panelScroll: panel.scrollTop }
}

async function preview(browser, width, height, hour, tone) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.route(/^https?:/, (route) => route.abort())
    await page.addInitScript(bridge)
    await page.clock.setFixedTime(new Date('2026-06-01T' + hour + ':00:00+08:00'))
    await page.goto(index)
    await page.locator('#pet[data-render="rig"] canvas').waitFor()
    const button = (action) => page.locator('[data-do="' + action + '"]')
    const shot = (label) =>
      page.screenshot({ path: join(dir, width + '-' + label + '.png'), omitBackground: true })
    const sample = async (label, primary) => {
      await page.mouse.move(1, 1)
      await page.evaluate(async () => {
        await document.fonts.ready
        const body = document.querySelector('#body')
        body.scrollTop = body.scrollLeft = 0
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      })
      const report = await page.evaluate(inspect)
      if (/^(home|paired)-/.test(label)) {
        if (report.scroll)
          report.issues.push('home needs ' + report.scroll + 'px vertical scrolling')
        const phase = await page.locator('.hero').getAttribute('data-phase')
        if (phase !== tone) report.issues.push('expected phase ' + tone + ', got ' + phase)
      }
      await shot(label)
      if (report.scroll > 0 && tone === 'day' && label !== 'postcard') {
        await page.locator('#body').evaluate((body) => (body.scrollTop = body.scrollHeight))
        await shot(label + '-end')
      }
      if (primary) {
        try {
          await page.locator(primary).click({ trial: true, timeout: 1600 })
        } catch {
          report.issues.push(primary + ' not actionable')
        }
      }
      results.push({ width, height, label, ...report })
    }
    if (await page.locator('.hero h1').evaluate((h) => h.scrollWidth > h.clientWidth))
      throw Error('clipped intro')
    if (await page.locator('.sill [data-lit=true]').count()) throw Error('unpaired lights')
    await sample('home-' + tone, '[data-do="pair"]')
    if (tone === 'day') {
      await button('pair').click()
      if ((await page.textContent('#body')).includes('join-0123456789abcdef'))
        throw Error('internal profile shown')
      const primary = await page.locator('#body .primary').getAttribute('data-do')
      if (primary !== (width === 400 ? 'invite' : 'join')) throw Error('wrong pairing role')
      await sample('join', '[data-do="join"]')
      if (width === 560) {
        await page.fill('#join', '１２３４-５６７８')
        await page.evaluate(() => {
          const button = document.querySelector('[data-do="join"]')
          button.click()
          button.click()
        })
        await page.locator('#join:enabled').waitFor()
        if ((await page.inputValue('#join')) !== '12345678') throw Error('lost code')
        if (
          await page.evaluate(() => window.layout.actions.filter((k) => k === 'join').length !== 1)
        )
          throw Error('duplicate pairing submission')
      }
      await button('invite').click()
      await button('copy').waitFor()
      await sample('code', '[data-do="copy"]')
      await page.evaluate(() => window.layout.request())
      await sample('request', '[data-do="approve"]')
      await page.evaluate(() => window.layout.request(true))
      await page.locator('#verified').waitFor()
      if (!(await button('approve').isDisabled()))
        throw Error('same-name approval needs verification')
      await page.check('#verified')
      await sample('same-name', '[data-do="approve"]')
      await page.evaluate(() => window.layout.offline())
      await page.getByText('主机未接受连接', { exact: false }).waitFor()
      if (await page.locator('.check-words').count()) throw Error('stale words')
      await sample('offline', '[data-do="care"]')
    }
    await page.evaluate(() => window.layout.pair())
    await page.locator('#wish').waitFor()
    await sample('paired-' + tone, '[data-do="wish"]')
    const lamps = await page
      .locator('.sill [data-lit]')
      .evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.lit === 'true')).join(''))
    if (lamps !== '0100111') throw Error('lamp history ' + lamps)
    if (tone === 'day') {
      await button('lamp:2026-06-01').focus()
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowLeft')
      if (!(await button('lamp:2026-05-30').evaluate((n) => n === document.activeElement)))
        throw Error('lamp keys')
      await page.keyboard.press('Enter')
      if ((await page.locator('.day-replay .entry').count()) !== 2) throw Error('wrong lamp target')
      await button('tab:0').click()
      await button('lamp:2026-05-26').click()
      await page.locator('.day-replay').waitFor()
      await button('tab:0').click()
      await button('week').click()
      if (await page.locator('.day-replay').count()) throw Error('stale day focus')
      await button('day:2026-05-30').click()
      if ((await page.locator('.day-replay .entry').count()) !== 2)
        throw Error('expected two gifts on Saturday')
      await sample('replay-day', '[data-do="day:2026-05-30"]')
      await button('day:2026-05-26').click()
      if (
        !(await page
          .locator('.day-replay')
          .textContent()
          .then((s) => s.includes('没有收发')))
      )
        throw Error('empty day')
      await button('day:2026-05-26').click()
      if (await page.locator('.day-replay').count()) throw Error('day did not collapse')
      await button('period').click()
    }
    if (tone === 'day') {
      await button('tab:1').click()
      await sample('suggestion', '[data-do="gift:due"]')
      await button('skip:due').click()
      await page.fill('#memory', '明天去看展')
      await sample('date-only', '[data-do="pick-date:2026-06-02T0900"]')
      if (await page.inputValue('#due')) throw Error('preselected draft')
      await button('pick-date:2026-06-02T2000').click()
      if ((await page.inputValue('#due')) !== '2026-06-02T20:00') throw Error('date choice')
      await button('tab:0').click()
      await button('tab:1').click()
      if ((await page.inputValue('#due')) !== '2026-06-02T20:00') throw Error('lost draft')
      await page.fill('#memory', '明天或后天看展')
      if ((await page.inputValue('#due')) || (await page.locator('#date-options button').count()))
        throw Error('ambiguous date')
      await button('quick:1').click()
      await page.fill('#memory', '周六去看展')
      if (!(await page.inputValue('#due')) || (await page.locator('#date-options button').count()))
        throw Error('overwrote manual due')
      await page.fill('#due', '')
      await page.fill('#memory', '小雨下周三面试，提前两天晚上八点二十分提醒我')
      if (
        (await page.inputValue('#due')) !== '' ||
        !/20:20/.test(await page.textContent('#time-hint'))
      )
        throw Error('local time preview')
      await sample('hint', '[data-do="parse"]')
      await button('parse').click()
      await page.check('#partner-care')
      if (
        !/20:20/.test(await page.inputValue('#due')) ||
        (await page.inputValue('#event')) !== '2026-06-10'
      )
        throw Error('wrong lead time')
      await sample('schedule', '[data-do="save"]')
      await page.fill('#memory', '明天下午一起去公园散步')
      if ((await page.inputValue('#due')) || (await page.inputValue('#event')))
        throw Error('stale inferred time')
      await button('quick:1').click()
      await page.check('#partner-care')
      await sample('care', '[data-do="save"]')
      await button('tab:2').click()
      await page.locator('[data-do="delete:word"]').waitFor()
      await sample('diary', '[data-do="export"]')
      await button('edit:word').evaluate((button) => button.scrollIntoView({ block: 'center' }))
      await shot('diary-long')
      await button('period').click()
      await sample('week', '[data-do="postcard"]')
      await button('postcard').click()
      await page.locator('#postcard img[src]').waitFor()
      await sample('postcard', '[data-do="card-save"]')
      await button('card-close').click()
      await button('tab:3').click()
      await sample('connection', '#presence')
      await page.click('#collapse')
      await sample('folded', '#share')
      await page.click('#focus')
      await sample('focus', '#focus')
      await page.click('#focus')
      await page.click('#house')
      await page.locator('#panel').waitFor()
    }
    if (tone === 'dusk') {
      await button('pass').click()
      await page.locator('#panel').waitFor({ state: 'hidden' })
      if (!(await page.evaluate(() => window.layout.actions.includes('throw'))))
        throw Error('no panel pass')
    }
    if (tone === 'night') {
      const r = await button('send').boundingBox()
      await page.mouse.move(r.x + 12, r.y + 24)
      await page.mouse.down()
      await page.mouse.move(r.x + 52, r.y + 24)
      await page.mouse.up()
      if (await page.evaluate(() => window.layout.actions.includes('send')))
        throw Error('drag sent a gift')
      await button('send').click()
      await page.locator('#panel').waitFor({ state: 'hidden' })
      if (!(await page.evaluate(() => window.layout.actions.includes('send'))))
        throw Error('no panel split')
    }
    if (errors.length) results.push({ width, height, label: 'renderer', issues: errors })
  } finally {
    await context.close()
  }
}

// Headless Chromium allocates a new temporary user-data directory, deleted on close.
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const [w, h] of [
    [560, 680],
    [400, 625],
    [320, 540],
  ])
    await preview(browser, w, h, 12, 'day')
  await preview(browser, 560, 680, 18, 'dusk')
  await preview(browser, 560, 680, 22, 'night')
} finally {
  await browser.close()
  writeFileSync(join(dir, 'report.json'), JSON.stringify(results, null, 2))
}
const failures = results.filter((x) => x.issues.length)
for (const entry of failures) console.error(entry.width, entry.label, entry.issues.join('; '))
console.log('Layout checks:', results.length, 'failures:', failures.length)
if (failures.length) process.exitCode = 1
