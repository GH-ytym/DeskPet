import { icon } from './art'

const el = (id: string) => document.getElementById(id)!
const body = el('body')
let lastTab = -1,
  lastMarkup = '',
  lastEditor = ''
const tabs = [
  ['home', '小窝'],
  ['heart', '关怀'],
  ['book', '生活手记'],
  ['link', '连接'],
]
const nav = document.querySelector('nav')!
nav.innerHTML = tabs
  .map(
    ([i, label], n) =>
      `<button role="tab" id="tab-${n}" aria-controls="body" data-do="tab:${n}">${icon(i)}<span>${label}</span></button>`,
  )
  .join('')

export function resetPanel() {
  lastTab = -1
  lastMarkup = ''
  lastEditor = ''
}

export function tabDestination(e: KeyboardEvent, tab: number) {
  if (!nav.contains(e.target as Node)) return
  return (
    {
      ArrowLeft: (tab + tabs.length - 1) % tabs.length,
      ArrowRight: (tab + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    } as Record<string, number>
  )[e.key]
}

// Keep the tab nodes mounted; incoming world changes should not keep resetting the reader.
export function updatePanel(tab: number, markup: string, editing: string, bindFields: () => void) {
  const same = lastTab === tab && (tab !== 1 || editing === lastEditor)
  if (!same) {
    Array.from(nav.children).forEach((node, i) => {
      node.setAttribute('aria-selected', String(tab === i))
      node.classList.toggle('selected', tab === i)
      ;(node as HTMLButtonElement).tabIndex = tab === i ? 0 : -1
    })
    body.setAttribute('aria-labelledby', 'tab-' + tab)
  }
  // Ignore unrelated world ticks while typing or reading an expanded entry.
  if (same && markup === lastMarkup) return
  const y = same ? body.scrollTop : 0
  const active = document.activeElement as HTMLElement | null
  const focus = same && active && body.contains(active) ? active : null
  const opened = same
    ? Array.from(body.querySelectorAll('details[open] summary'), (e) => e.textContent)
    : []
  const range =
    focus instanceof HTMLTextAreaElement || focus instanceof HTMLInputElement
      ? [focus.selectionStart, focus.selectionEnd]
      : null
  const hint = same && tab === 1 ? document.getElementById('candidate')?.textContent : null
  lastMarkup = markup
  lastTab = tab
  body.innerHTML = markup
  lastEditor = editing
  bindFields()
  if (hint && tab === 1 && !el('candidate').textContent) el('candidate').textContent = hint
  for (const item of body.querySelectorAll('details'))
    if (opened.includes(item.querySelector('summary')?.textContent ?? '')) item.open = true
  if (focus && document.hasFocus()) {
    const replacement = focus.id
      ? document.getElementById(focus.id)
      : focus.dataset.do
        ? Array.from(body.querySelectorAll<HTMLElement>('[data-do]')).find(
            (e) => e.dataset.do === focus.dataset.do,
          )
        : null
    replacement?.focus({ preventScroll: true })
    if (
      range &&
      range[0] !== null &&
      (replacement instanceof HTMLInputElement || replacement instanceof HTMLTextAreaElement)
    )
      replacement.setSelectionRange(range[0], range[1])
  }
  body.scrollTop = y
}
