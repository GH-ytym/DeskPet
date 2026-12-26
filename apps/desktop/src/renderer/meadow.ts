type Phase = 'day' | 'dusk' | 'night'

// Paint from the farthest ridge forwards; the cream mist is behind the title,
// not a tint over the flowers or the character that sits at 74% of the frame.
const paints = {
  day: {
    sky: '#92d6da',
    haze: '#d3efdf',
    glow: '#fff3bc',
    fog: '#fff9e5',
    cloud: '#fffef2',
    far: '#95bdb4',
    mid: '#72aa9c',
    forest: '#447f71',
    pine: '#255e55',
    field: '#dbdf82',
    hill: '#90bc79',
    bank: '#579963',
    grass: '#33745a',
    brook: '#8cd4c8',
    trail: '#ffe7a7',
    sun: '#ffca58',
    edge: '#ffed9c',
    roof: '#bd5140',
  },
  dusk: {
    sky: '#9f8dbf',
    haze: '#ffac94',
    glow: '#ffdb92',
    fog: '#ffefd7',
    cloud: '#ffe1b9',
    far: '#b88592',
    mid: '#95778b',
    forest: '#66647b',
    pine: '#424865',
    field: '#f9c478',
    hill: '#b69568',
    bank: '#786f60',
    grass: '#465555',
    brook: '#edac8b',
    trail: '#ffe3a3',
    sun: '#fff0a9',
    edge: '#ffcd83',
    roof: '#a43f46',
  },
  night: {
    sky: '#243159',
    haze: '#536ca4',
    glow: '#e3abcd',
    fog: '#fff5e3',
    cloud: '#a6b1d9',
    far: '#6579a5',
    mid: '#455d8d',
    forest: '#334978',
    pine: '#1e365c',
    field: '#79a8a1',
    hill: '#477b80',
    bank: '#26566a',
    grass: '#163e52',
    brook: '#87c4d8',
    trail: '#baaf9a',
    sun: '#fff4c2',
    edge: '#b5e3d3',
    roof: '#8e455a',
  },
}

function skyLights(phase: Phase, id: string, throughWindow: boolean) {
  const night = phase === 'night'
  const y = phase === 'dusk' ? 55 : 32
  const stars =
    phase === 'day'
      ? ''
      : `<g fill="#fff8ca">
    <path d="M258 17h1m19-7h1m30 7h1m24 13h1m18-22h1m12 28h1m31-22h1m-3 25h1m36-31h1m5 33h1m34-32h1m-8 22h1m-144-7h1" stroke="#fffce2" stroke-linecap="round" stroke-width="1.3"/>
    <g class="wr-meadow-lights">
      <path d="M268 31q0 4 3 4-3 0-3 4 0-4-3-4 3 0 3-4M416 21q0 5 4 5-4 0-4 5 0-5-4-5 4 0 4-5M446 9q0 4 3 4-3 0-3 4 0-4-3-4 3 0 3-4"/>
    </g>
  </g>`
  return `${stars}<g transform="translate(${throughWindow ? 269 : 291} ${throughWindow ? Math.max(y, 46) : y})">
    <circle r="46" fill="url(#${id}-halo)" opacity=".5"/>
    ${
      night
        ? `<path fill="#fff6cb" d="M7-15A16 16 0 1 0 15 7Q5 12-2 3T7-15Z"/>
      <path fill="#fff6cb" d="M9-10q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4"/>`
        : `<circle r="19" fill="${paints[phase].sun}" stroke="#ffefbe" stroke-width="1.5"/>
       <g stroke="#fff6c8" stroke-linecap="round" stroke-width="2"><path d="M0-24v-4m12 7 2-3m7 12 4-2M-12-21l-2-3m-7 12-4-2m1 14h-4m52 0h4"/></g>`
    }
  </g>`
}

const trees = `<path d="M-1 0v-8l-9 2 7-11-5 1 6-10-3 1 5-13 5 13-3-1 6 10-5-1 7 11-9-2v8Z"/>
<path d="M0-37l-4 11 3-1-6 10 5-1-6 10 6-5 3-10Z" fill="#ffefbf" opacity=".22"/>`

function cabin(id: string, phase: Phase) {
  const dark = phase === 'night'
  return `<g transform="translate(441 103)" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cy="1" rx="28" ry="3.7" fill="#243930" opacity=".3"/>
    <g class="wr-meadow-wisp" fill="none" stroke="#fff8e8">
      <path d="M10-30C20-39 0-39 14-47C27-54 6-57 21-64" stroke-width="3.1" opacity=".58"/>
      <path d="M9-33C14-38-2-42 12-50C19-54 9-57 15-61" stroke-width="1.1" opacity=".45"/>
    </g>
    <path fill="#a04b38" d="M7-21v-15h6v15Z"/><path fill="#753844" d="M6-34v-3h8v3Z"/>
    <path d="M-21 0v-15l12-15L6-16H21V0Z" fill="${dark ? '#e2ac86' : '#fff1bd'}"/>
    <path d="M3-17h18V0H3Z" fill="${dark ? '#a46868' : '#ebb575'}"/>
    <path d="M-10-30H9Q16-27 24-14L2-13Z" fill="${paints[phase].roof}"/>
    <path d="M-6-28H8m-9 4h12m-9 4h14M5-16h15" fill="none" stroke="#ffb57d" opacity=".67"/>
    <path d="M-23-13Q-16-26-10-30Q-3-26 5-13H24" stroke="#783844" stroke-width="3.2" fill="none"/>
    <path d="M-24-15Q-16-28-10-31L8-31" stroke="#ffae70" stroke-width="2" fill="none"/>
    <circle cx="-9.5" cy="-17" r="3.1" fill="#ffe782" stroke="#9a5440" stroke-width="1.4"/>
    <path d="M-13 0v-7q3-6 7 0v7Z" fill="#794732"/><circle cx="-8" cy="-4" r=".75" fill="#ffe198"/>
    <circle cx="12" cy="-7" r="19" fill="url(#${id}-halo)" opacity="${dark ? 1 : 0.56}"/>
    <path d="M7-3v-8h10v8Z" fill="#fff4a0" stroke="#824740" stroke-width="1.4"/>
    <path d="M12-10v7m-5-4h10" stroke="#a86141"/>
    <circle cx="-16.5" cy="-7.5" r="7" fill="url(#${id}-halo)"/>
    <path d="M-18-10h3l-1.5-2Z" fill="#855546"/><circle cx="-16.5" cy="-8" r="1.7" fill="#fff7a1"/>
    <path d="M-18-1h16" stroke="#bf885b" stroke-width="2"/>
  </g>`
}

function wildflowers(id: string) {
  return [
    [9, 142, 0.91],
    [23, 134, 1],
    [36, 147, 1.4],
    [51, 137, 0.75],
    [75, 145, 0.84],
    [99, 146, 0.64],
    [276, 144, 0.85],
    [290, 138, 0.64],
    [405, 143, 0.8],
    [452, 143, 0.72],
    [467, 135, 1],
    [475, 145, 1.3],
  ]
    .map(
      ([x, y, s], i) =>
        `<use href="#${id}-daisy" fill="${['#ffcf54', '#fff8d3', '#ff9b75'][i % 3]}" transform="translate(${x} ${y}) scale(${s}) rotate(${i % 2 ? 18 : -14})"/>`,
    )
    .join('')
}

export function meadow(phase: Phase, throughWindow = false): string {
  const c = paints[phase]
  const id = 'wr-hollow-' + phase
  return `<svg class="meadow" viewBox="0 0 480 148" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <style>
      @media (prefers-reduced-motion:no-preference) {
        .meadow .wr-meadow-wisp { animation:wr-meadow-wisp 7s ease-in-out infinite alternate }
        .meadow .wr-meadow-lights { animation:wr-meadow-spark 3.8s ease-in-out infinite alternate }
      }
      @keyframes wr-meadow-wisp { to { transform:translate(2px,-3px);opacity:.56 } }
      @keyframes wr-meadow-spark { to { opacity:.44 } }
    </style>
    <defs>
      <linearGradient id="${id}-sky" x2="0" y2="1">
        <stop stop-color="${c.sky}"/><stop offset=".46" stop-color="${c.haze}"/><stop offset=".79" stop-color="${c.glow}"/>
      </linearGradient>
      <radialGradient id="${id}-fog" cx=".04" cy=".5" r=".66" gradientTransform="translate(0 -.61) scale(1 2.3)">
        <stop stop-color="${c.fog}"/><stop offset=".48" stop-color="${c.fog}" stop-opacity=".98"/>
        <stop offset=".62" stop-color="${c.fog}" stop-opacity=".93"/>
        <stop offset=".75" stop-color="${c.fog}" stop-opacity=".69"/>
        <stop offset=".88" stop-color="${c.fog}" stop-opacity=".18"/>
        <stop offset="1" stop-color="${c.fog}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${id}-halo">
        <stop stop-color="#fff7a6"/><stop offset="1" stop-color="#ffdc72" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${id}-grass" x2="0.1" y2="1">
        <stop stop-color="${c.field}"/><stop offset=".93" stop-color="${c.hill}"/>
      </linearGradient>
      <g id="${id}-pine">${trees}</g>
      <pattern id="${id}-grain" width="82" height="31" patternUnits="userSpaceOnUse">
        <path d="M10 13l2-1m23-4 5-1m8 3 1 1m8 10h4m1-17h1m12 8h4M15 21h2m7 6h4M6 6h2m52 18 1-1m12-2h5M28 18h3M4 25h2m28 2 1-1m13-3h2M19 4h1m52 23 1 1M3 15l1-1" stroke="#fff8ca" stroke-width=".84" stroke-linecap="round"/>
        <path d="M10 20h4m2-9h2m10-5 2-1m-3 7h4m7 10h1m3-8 3-1m-2-8h2m10 9h3m11 6h1m-2-10 3-1m3 17h1M4 29h3" stroke="#5c4a37" stroke-width=".76" stroke-linecap="round"/>
      </pattern>
      <g id="${id}-daisy">
        <path d="M0 0q-1-6-5-9 1 4 4 5m1 4q0-7 4-8-1 3-4 4" stroke="${c.hill}" stroke-width=".9" fill="${c.field}"/>
        <path d="M0-12c-4-6 4-6 1-1 4-5 7 1 1 1 6 0 2 6-1 1 1 6-5 4-2 0-5 3-6-4 1-1Z"/>
        <circle cy="-12" r="1.35" fill="#f19a35"/>
      </g>
    </defs>
    <path d="M0 0h480v148H0Z" fill="url(#${id}-sky)"/>
    ${skyLights(phase, id, throughWindow)}
    <g fill="${c.cloud}" opacity=".81">
      <path d="M203 57q4-6 16-5 3-10 17-8 11-18 28-4 8-1 13 7 14-3 18 3l16 2q-5 2-30 2l-47 2Z"/>
      <path d="M345 43q1-4 24-4 3-8 13-5 11-17 24-5 14-1 15 8 23 0 26 3l-35 2Z"/>
      <path d="M428 58q23-3 28-2 14-12 26-9v7Z"/>
    </g>
    <path d="M0 96Q47 78 98 98L126 96Q170 106 210 88L240 82L254 73L266 75L282 63L292 67L303 58L324 68L359 42L377 51L387 49L405 65L437 47L465 63L480 59V148H0Z" fill="${c.far}"/>
    <path d="M261 80L282 63L292 67L282 66L279 70L275 69ZM300 77L359 42L339 61L346 61L337 72ZM405 65L437 47L430 56L434 54L418 66Z" fill="${c.glow}" opacity=".45"/>
    <path d="M0 108Q53 84 135 105T246 96L282 80Q309 87 345 65Q393 90 414 76T480 51V148H0Z" fill="${c.mid}"/>
    <g fill="${c.forest}">
      <path d="M0 130Q127 96 199 110Q254 105 277 95T331 90Q371 97 401 86T480 81V148H0Z"/>
      <use href="#${id}-pine" transform="translate(244 109) scale(.56)"/>
      <use href="#${id}-pine" transform="translate(256 108) scale(.78)"/>
      <use href="#${id}-pine" transform="translate(267 105) scale(.5)"/>
      <use href="#${id}-pine" transform="translate(287 102) scale(.78)"/>
      <use href="#${id}-pine" transform="translate(395 99) scale(.82)"/>
      <use href="#${id}-pine" transform="translate(407 103) scale(1.08)"/>
    </g>
    <path fill="${c.hill}" d="M0 109Q91 101 148 112T294 102Q352 92 410 110L480 148H0Z"/>
    ${throughWindow ? '' : `<path fill="url(#${id}-fog)" d="M0 0h480v140H0Z"/>`}
    <path d="M0 117Q35 102 93 108T174 121Q221 128 269 108Q237 124 175 135L0 148Z" fill="${c.hill}"/>
    <path d="M0 117Q50 97 126 113Q47 106 0 122Z" fill="${c.field}"/>
    <path d="M278 107Q290 112 247 118C220 122 203 128 218 133Q229 139 163 148H87C136 135 201 141 199 133Q193 124 247 115Q282 111 273 107Z" fill="${c.brook}"/>
    <path fill="none" stroke="${c.glow}" stroke-linecap="round" opacity=".87" d="M248 117h6m-35 9h-5m-4 2h3m-7 5h10m-19 7h16m-29 2h14"/>
    <path d="M0 126Q61 105 172 131Q192 138 220 121Q166 151 0 148Z" fill="${c.bank}"/>
    <path d="M0 132Q57 120 130 138T183 148H0Z" fill="${c.grass}"/>
    <path d="M211 149C260 130 207 128 274 115Q293 110 269 107Q316 100 343 106Q399 92 480 96V149Z" fill="url(#${id}-grass)"/>
    <path fill="${c.pine}" d="M373 106Q383 96 398 98T412 95Q423 92 426 101Q448 104 480 87V102Q444 101 373 106Z"/>
    <g fill="${c.pine}">
      <use href="#${id}-pine" transform="translate(418 103) scale(.76)"/>
      <use href="#${id}-pine" transform="translate(467 104) scale(1.03)"/>
      <use href="#${id}-pine" transform="translate(478 101) scale(1.43)"/>
    </g>
    ${cabin(id, phase)}
    <path fill="${c.trail}" d="M430 103Q400 109 421 116C441 123 471 119 452 132L435 148H404C421 134 467 127 423 119Q388 111 427 103Z"/>
    <g fill="none" stroke="${c.pine}" stroke-linecap="round">
      <path d="M178 132Q202 119 239 132M181 127Q202 114 240 127" stroke-width="2.6"/>
      <path d="M183 134l-2-10m14 4-1-9m15 8v-9m16 10 2-8m9 14 2-10" stroke-width="1.7"/>
      <path d="M181 126Q202 113 240 126" stroke="${c.edge}"/>
    </g>
    <path d="M215 149Q228 142 227 132Q255 119 280 126T338 127L412 130L389 148Z" fill="${c.bank}"/>
    <path d="M163 134q2-4 5-3 4-5 9-1 7-2 9 3h-23M223 134q3-3 6-2 6-7 10-3 4-2 8 1Z" fill="${c.bank}"/>
    <path d="M443 114q12-5 25-1m-54 17-10-1m-281-7q-22-5-33-3M274 120q9-4 17-4" fill="none" stroke="${c.hill}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M202 148Q232 138 256 139T324 131Q371 125 408 136Q450 147 480 114V148Z" fill="${c.grass}"/>
    <path d="M178 132Q162 128 149 129M230 133Q260 118 290 127M265 114L287 110M449 113L472 107" stroke="${c.edge}" stroke-width="1.5" opacity=".66" fill="none"/>
    <path d="M4 131l1-12 5 11 7-5-2 6 13-4-6 7M58 139l2-13 3 10 6-7-2 12M244 145l-3-11 7 7 3-8 1 11M459 136l2-11 4 6 5-10-1 14M473 130l1-9 8-10v15" fill="${c.grass}"/>
    <path fill="none" stroke="${c.edge}" stroke-linecap="round" stroke-width="1.4" opacity=".72" d="M17 116l2 1m56-7 4 1m-20 5h5m29 4 3-1m22 4 3 1m9 10-1-3m7 3 3-4m9 6h5m100 1 5-1m15-2-1-4m18-8h5m3 16 3-2m90 4h5m-1-14 9 2m8-6 4-1m36 16 2-2m3-24 4-1"/>
    ${wildflowers(id)}
    <path d="M0 0h480v148H0Z" fill="url(#${id}-grain)" opacity=".047"/>
    ${phase === 'day' ? '' : `<g class="wr-meadow-lights" fill="#fff5b4"><circle cx="58" cy="108" r="1.6"/><circle cx="113" cy="121" r="1.2"/><circle cx="261" cy="108" r="1.6"/><circle cx="397" cy="92" r="1.45"/><circle cx="464" cy="120" r="1.9"/></g>`}
  </svg>`
}
