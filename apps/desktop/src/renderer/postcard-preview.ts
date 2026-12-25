import type { LocalState } from '../../../../packages/protocol/messages'
import { diarySummary, landscapePhase } from './diary-summary'
import { drawPostcard } from './postcard'

const dialog = document.querySelector<HTMLDialogElement>('#postcard')!
const picture = dialog.querySelector('img')!
const message = dialog.querySelector('small')!
const save = dialog.querySelector<HTMLButtonElement>('[data-do="card-save"]')!
let draft: Uint8Array | undefined
let generation = 0

export function dismissCard() {
  generation++
  draft = undefined
  picture.removeAttribute('src')
  if (dialog.open) dialog.close()
}
dialog.oncancel = dismissCard

export async function previewCard(local: LocalState) {
  const id = ++generation
  draft = undefined
  save.disabled = true
  message.textContent = '正在绘制明信片…'
  picture.hidden = true
  dialog.showModal()
  try {
    const { stats } = diarySummary(local, true)
    const png = await drawPostcard({ ...stats, phase: landscapePhase() })
    if (generation !== id) return
    const reader = new FileReader()
    reader.onload = () => {
      if (generation !== id) return
      picture.src = String(reader.result)
      picture.alt = `近七天有 ${stats.days} 天有收发记录，送出 ${stats.sent} 份，收到 ${stats.received} 份。`
      picture.hidden = false
      save.disabled = false
      draft = png
      message.textContent = '仅含七日收发统计，不含昵称、备忘或星轨。'
    }
    reader.onerror = () => {
      if (generation === id) message.textContent = '预览失败，请返回重试。'
    }
    reader.readAsDataURL(new Blob([new Uint8Array(png)], { type: 'image/png' }))
  } catch {
    if (generation === id) message.textContent = '绘制失败，请返回重试。'
  }
}
export async function saveCard(room: string) {
  if (!draft || save.disabled) return
  const id = generation
  save.disabled = true
  try {
    const saved = await window.desk.exportPostcard(draft, room)
    if (generation === id)
      message.textContent = saved
        ? '已保存到本机，没有发送给任何人。'
        : '未保存，仍可以重新选择 PNG 文件。'
  } catch {
    if (generation === id) message.textContent = '未写入，请检查磁盘和文件权限。'
  } finally {
    if (generation === id) save.disabled = false
  }
}
