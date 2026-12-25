import svg from '../../assets/thread.svg'
export const pet = svg
export const icons: Record<string, string> = {
  home: 'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  heart: 'M12 20 4 12C-2 5 7 1 12 7c5-6 14-2 8 5Z',
  book: 'M5 3h14v18H5z M8 3v18 M11 9h5 M11 13h3',
  moon: 'M20 15A9 9 0 0 1 9 3a9.3 9.3 0 1 0 11 12Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'M5 9l7 7 7-7',
  link: 'M9 14l6-6M11 6l2-2a5 5 0 0 1 7 7l-3 3a5 5 0 0 1-5 1M13 18l-2 2a5 5 0 1 1-7-7l3-3',
  copy: 'M9 8h11v13H9zM5 16H3V3h12v2',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  check: 'M4 12l5 5L20 6',
  edit: 'm5 15 12-12 4 4-12 12-6 2Z',
  trash: 'M4 6h16M10 3h4M7 6l1 15h8l1-15M10 10v7M14 10v7',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',
  spark: 'M12 2Q12 12 22 12Q12 12 12 22Q12 12 2 12Q12 12 12 2Z',
}
export const icon = (name: string) =>
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[name] +
  '"/></svg>'
export function potato(large = true, cut = 0) {
  const seam = cut ? 'L44 15 49 23 40 27 46 34 40 42' : 'L39 18 48 21 41 30 48 35 40 42'
  const path = large
    ? 'M42 10' + seam + ' Q-9 53 6 26 Q14 10 42 10Z'
    : 'M42 10 ' + seam + ' Q80 43 70 26 Q65 13 42 10Z'
  return `<svg viewBox="${large ? '0 1 53 51' : '36 1 43 51'}" class="yam"><path d="${path}" stroke="#693629" stroke-width="3" stroke-linejoin="round" fill="#ad453b"/><path d="M42 10${seam} Q${large ? '17 43 21 26 Q23 15' : '68 38 61 26 Q58 17'} 42 10Z" fill="#ffbd38" stroke="#8f4826" stroke-width="2"/><path d="M42 16l-3 6 6 1-5 4 6 3-5 4" fill="none" stroke="#ffe084" stroke-width="4"/></svg>`
}
export const landscape = `<svg viewBox="0 0 500 148" preserveAspectRatio="none" class="meadow">
<circle cx="400" cy="55" r="34" fill="#ffca72"/>
<path fill="#fff9e4" d="M286 51q3-14 19-12q8-23 29-9q10 1 11 12q14-2 16 9ZM420 71q2-10 15-10q8-18 26-7q8 0 8 10l10 7Z"/>
<path d="M0 125Q86 73 206 111T422 85Q480 64 500 89V148H0Z" fill="#cdd8b8"/>
<path d="M0 112Q99 85 207 125T425 105Q464 87 500 100V148H0Z" fill="#8eaf8e"/>
<g fill="#486f5c"><path d="M405 127l22-64 21 64H392l-10-41-16 41h-23l-11-29-10 29M461 134l15-53 19 53M18 135l9-25 9 25"/></g>
<path d="M0 132Q110 117 233 137T500 121V150H0Z" fill="#638f77"/>
<path d="M244 43q7 0 9 6q3-8 9-9M278 22q5 1 6 5q2-6 6-6" stroke="#7a9484" stroke-width="2" fill="none"/>
</svg>`
