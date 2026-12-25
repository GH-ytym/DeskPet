export const esc = (v: string) => v.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const btn = (id: string, html: string, cls = 'secondary') =>
  '<button data-do="' + id + '" class="' + cls + '">' + html + '</button>'
export const date = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export const mood: Record<string, string> = {
  work: '白天 · 伏案时光',
  rest: '夜间 · 小憩时光',
  away: '暂离',
  quiet: '静静歇会儿',
  '': '未共享状态',
}
