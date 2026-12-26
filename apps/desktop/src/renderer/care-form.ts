import { parseSchedule, sensitive, dateChoices } from '../main/reminders'
import type { Bridge } from '../preload/desktop-bridge'

const field = (id: string) => document.getElementById(id) as HTMLInputElement
const message = (text: string) => {
  document.getElementById('candidate')!.textContent = text
}

// Only the in-memory draft knows which dates came from a suggestion. Never
// silently carry a guessed date into a different sentence, or erase manual choices.
let revision = 0
export function formChanged(id: string) {
  revision++
  message('')
  if (id === 'memory') {
    for (const key of ['due', 'event']) {
      const node = field(key)
      if (node.hasAttribute('data-inferred')) {
        node.value = ''
        node.removeAttribute('data-inferred')
      }
    }
  } else if (id === 'due' || id === 'event') field(id).removeAttribute('data-inferred')
  updateForm()
}
function showDateChoices(text: string) {
  const group = field('date-options')
  const choices = field('due').value ? [] : dateChoices(text)
  const signature = choices.join(',')
  if (group.dataset.choices === signature) return
  group.dataset.choices = signature
  group.hidden = !choices.length
  document.querySelector<HTMLButtonElement>('[data-do="parse"]')!.hidden = !!choices.length
  group.replaceChildren()
  if (!choices.length) return
  const d = new Date(choices[0])
  group.append(`${d.getMonth() + 1}/${d.getDate()} 周${'日一二三四五六'[d.getDay()]}`)
  for (const choice of choices) {
    const option = document.createElement('button')
    option.dataset.do = 'pick-date:' + choice.replace(':', '')
    option.textContent = choice.slice(-5)
    option.setAttribute('aria-label', '填入 ' + choice.replace('T', ' '))
    group.append(option)
  }
}

export function pickDate(value: string, saveDraft: () => void) {
  const choice = dateChoices(field('memory').value).find((t) => t.replace(':', '') === value)
  const due = field('due')
  if (!choice || due.value) {
    refreshTimeHint()
    return message('日期或时间有变，请重新核对。')
  }
  revision++
  due.value = choice
  due.setAttribute('data-inferred', '')
  message('已填入提醒时刻，核对后再保存。')
  updateForm()
  saveDraft()
  due.focus({ preventScroll: true })
}

export function refreshTimeHint() {
  const text = field('memory').value
  showDateChoices(text)
  const slot = document.getElementById('time-hint')!
  const { due } = parseSchedule(text)
  const d = new Date(due)
  const label =
    due && +d > Date.now()
      ? `填入 ${d.getMonth() + 1}/${d.getDate()} 周${'日一二三四五六'[d.getDay()]} ${due.slice(-5)}`
      : ''
  const changed = slot.dataset.due !== due
  slot.dataset.due = due
  slot.textContent = label || '本机提取时间'
  slot.parentElement?.toggleAttribute('data-suggested', !!label)
  return changed
}
export function readForm() {
  return {
    text: field('memory').value,
    inferredDue: field('due').hasAttribute('data-inferred'),
    inferredEvent: field('event').hasAttribute('data-inferred'),
    due: field('due').value,
    eventDate: field('event').value,
    partnerCare: field('partner-care').checked,
  }
}
export function updateForm() {
  refreshTimeHint()
  const check = field('partner-care')
  const privateOnly = sensitive(field('memory').value)
  if (privateOnly) check.checked = false
  check.disabled = privateOnly
  const model = document.querySelector<HTMLButtonElement>('[data-do="model"]')
  if (model) model.disabled = privateOnly
  field('event-opt').hidden = !check.checked
  if (privateOnly) message('敏感事项仅在本机提醒，不使用模型。')
}
export function restoreForm(draft?: ReturnType<typeof readForm>) {
  if (draft) {
    field('due').toggleAttribute('data-inferred', draft.inferredDue)
    field('event').toggleAttribute('data-inferred', draft.inferredEvent)
    field('memory').value = draft.text
    field('due').value = draft.due
    field('event').value = draft.eventDate
    field('partner-care').checked = draft.partnerCare
  }
  updateForm()
}

export async function propose(api: Bridge, model: boolean, saveDraft: () => void) {
  if (!model && refreshTimeHint()) return message('时间有变，请核对新时刻后再填入。')
  const request = ++revision
  const area = field('memory')
  const full = area.value
  const text = model ? full.slice(area.selectionStart ?? 0, area.selectionEnd ?? 0).trim() : full
  const last = JSON.stringify(readForm())
  const current = () =>
    request === revision &&
    area.isConnected &&
    !field('panel').hidden &&
    JSON.stringify(readForm()) === last
  const now = new Date()
  const { due: t, eventDate: day } = parseSchedule(text, now)
  let hint = ''
  if (model) {
    if (!text) return message('请先在备忘里选中允许模型读取的那一段。')
    if (sensitive(full)) return message('请使用本机填写。')
    if (!confirm('只向已配置的模型服务发送以下选中文字，是否继续？\n\n' + text)) return
    message('正在提取候选…')
    const raw = await api.extract(text).catch(() => null)
    if (!current()) return
    if (!raw) return message('模型暂不可用或候选不可靠，请本机提取或手填。')
    hint =
      '候选：' +
      [raw.subjectLabel, raw.eventKind, raw.dateText, raw.reminderText]
        .filter(Boolean)
        .join(' · ') +
      '。'
    const picked = parseSchedule(raw.dateText + raw.reminderText, now)
    const all = parseSchedule(full, now)
    if (
      raw.uncertainties.length ||
      !raw.reminderText ||
      !t ||
      picked.due !== t ||
      picked.eventDate !== day ||
      all.due !== t ||
      all.eventDate !== day
    ) {
      return message(hint + '人物或日期不明确，请手动核对。')
    }
  }
  if (t && +new Date(t) <= Date.now()) return message(hint + '这个时间已过，请重新选择。')
  for (const [id, value] of [
    ['due', t],
    ['event', day],
  ]) {
    if (!value) continue
    const node = field(id)
    if (node.value !== value) {
      node.value = value
      node.setAttribute('data-inferred', '')
    }
  }
  message(
    hint +
      (day ? '事件日 ' + day + '。' : '') +
      (t ? '请核对时间。' : '未确定提醒时刻，请手选。') +
      (/她|他|对方/.test(text) ? '请自行确认对象。' : ''),
  )
  saveDraft()
}
