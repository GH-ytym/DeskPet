import type { LocalState } from '../../../../packages/protocol/messages'

// Drafts never enter the local archive. A nickname change forces a new hello;
// only that reconnect may retain an unsubmitted code. Never replay a request.
export class PairingForm {
  private name?: string
  private code = ''
  private pending = ''
  private renameUntil = 0

  get busy() {
    return !!this.pending || !!this.renameUntil
  }

  get renaming() {
    return this.renameUntil > 0
  }

  get joinCode() {
    return this.code
  }

  edit(field: HTMLInputElement) {
    if (field.id === 'name') this.name = field.value
    if (field.id === 'join') {
      this.code = field.value.normalize('NFKC').replace(/[\s-]/g, '')
      if (this.code !== field.value) field.value = this.code
    }
  }

  bind() {
    const name = document.querySelector<HTMLInputElement>('#name:not([readonly])')
    const join = document.querySelector<HTMLInputElement>('#join')
    if (name && this.name !== undefined) name.value = this.name
    if (join) join.value = this.code
    this.lock()
  }

  private lock() {
    for (const field of document.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
      '#name, #join, [data-do="name"], [data-do="invite"], [data-do="join"]',
    ))
      field.disabled = this.busy
  }

  submit(id: string) {
    this.pending = id
    this.lock()
  }

  settle(id: string) {
    if (this.pending !== id) return
    this.pending = ''
    this.lock()
  }

  clear() {
    this.code = ''
    this.pending = ''
    this.name = undefined
    this.renameUntil = 0
    this.lock()
  }

  disconnect() {
    if (this.renaming) return
    // Keep an unsaved nickname, but never restore a code after a normal outage.
    this.code = ''
    this.pending = ''
  }

  reconnected() {
    if (!this.renaming) return
    if (performance.now() >= this.renameUntil) this.code = ''
    this.renameUntil = 0
    this.lock()
  }

  async saveName(local: LocalState, save: () => Promise<void>, tip: (s: string) => void) {
    const field = document.querySelector<HTMLInputElement>('#name:not([readonly])')
    if (this.busy || !field) return
    const previous = local.name
    const next = field.value.replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').trim()
    if (!next) return tip('请填写有效昵称')
    field.value = next
    this.name = undefined
    if (next === previous) return
    this.renameUntil = performance.now() + 300000
    local.name = next
    this.lock()
    try {
      await save()
      tip('昵称已保存')
    } catch {
      local.name = previous
      this.name = next
      this.renameUntil = 0
      this.lock()
    }
  }
}
