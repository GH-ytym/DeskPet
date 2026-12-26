export const pet = '<i class="portrait" aria-hidden="true"></i>'
export const icons: Record<string, string> = {
  yam: 'M3 20C4 17 2 13 7 8S17 5 20 3C19 7 23 11 16 17S8 19 3 20Z M8 11Q12 6 17 7Q17 12 12 14Z M7 16h.1',
  yarn: 'M18 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M3 8Q10 10 13 18 M6 5Q13 7 17 14 M14 5L10 7 M8 11L4 15 M13 18Q16 16 18 19T22 18',
  flutter:
    'M12 11C8 4 1 2 2 8Q2 12 6 13C1 18 9 23 12 15C15 23 23 18 18 13Q22 12 22 8C23 2 16 4 12 11V16 M10 3L12 6 14 3',
  home: 'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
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
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[name] +
  '"/></svg>'
export const parcel = '<i class="box"></i><i class="box lid"></i>'
export const portion = (large: boolean, cut: number, luck: boolean) =>
  '<i class="portion' +
  (large ? '' : ' small') +
  (cut ? ' notch' : '') +
  '"></i>' +
  (large && luck ? '<span class="star">★</span>' : '')
export const steam =
  '<svg class="vapor" viewBox="0 0 30 42"><path pathLength="1" d="M13 40Q20 32 9 23C-7 11 9 0 15 13C24 0 35 15 20 22L14 26"/></svg>'
