import { eventDay, inferDue, sensitive } from '../main/reminders'
import type { Bridge } from '../preload/desktop-bridge'

const field = (id: string) => document.getElementById(id) as HTMLInputElement
const message = (text: string) => {
  document.getElementById('candidate')!.textContent = text
}

export function readForm() {
  return {
    text: field('memory').value,
    due: field('due').value,
    eventDate: field('event').value,
    partnerCare: field('partner-care').checked,
  }
}
export function updateForm() {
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
    field('memory').value = draft.text
    field('due').value = draft.due
    field('event').value = draft.eventDate
    field('partner-care').checked = draft.partnerCare
  }
  updateForm()
}

export async function propose(api: Bridge, model: boolean, saveDraft: () => void) {
  const area = field('memory')
  const full = area.value
  const text = model ? full.slice(area.selectionStart ?? 0, area.selectionEnd ?? 0).trim() : full
  const last = JSON.stringify(readForm())
  const current = () =>
    area.isConnected && !field('panel').hidden && JSON.stringify(readForm()) === last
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
    if (
      raw.uncertainties.length ||
      !raw.reminderText ||
      !inferDue(text) ||
      inferDue(raw.dateText + raw.reminderText) !== inferDue(text) ||
      (text !== full && inferDue(full) !== inferDue(text))
    ) {
      return message(hint + '人物或日期不明确，请手动核对。')
    }
  }
  const t = inferDue(text),
    day = eventDay(text)
  if (t) field('due').value = t
  if (day) field('event').value = day
  message(
    hint +
      (day ? '事件日 ' + day + '。' : '') +
      (t ? '请核对时间。' : '未确定提醒时刻，请手选。') +
      (/她|他|对方/.test(text) ? '请自行确认对象。' : ''),
  )
  saveDraft()
}
