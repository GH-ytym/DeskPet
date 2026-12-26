import { meadow } from './meadow'

type Phase = Parameters<typeof meadow>[0]
export function growthStage(count: number) {
  return count >= 5 ? 3 : count >= 3 ? 2 : count >= 1 ? 1 : 0
}

// A lamp for each calendar day, oldest on the left. No streak or read receipt.
function lamps(days: boolean[]) {
  return `<path d="M204 0Q340 40 480 -2" fill="none" stroke="#67433d" stroke-width="1.6"/>
  ${days
    .map((active, i) => {
      const x = 233 + i * 36
      const t = (x - 204) / 276
      const y = (80 * t * (1 - t) - 2 * t * t).toFixed(1)
      return `<g transform="translate(${x} ${y})" data-lit="${active}">
     <path d="M0 -1v6" stroke="#634038" stroke-width="2"/>
     <rect x="-3" y="3" width="6" height="4" rx="1.4" fill="#8b5239"/>
     ${active ? '<circle cy="11" r="17" fill="url(#wr-lamp)"/>' : ''}
     <circle cy="11" r="5.1" stroke="${active ? '#ffca63' : '#835445'}" fill="${active ? '#fffad3' : '#e5cab0'}"/>
     <path d="M-3 11q0-2 2-3" fill="none" stroke="#fff9e3" stroke-linecap="round"/>
    </g>`
    })
    .join('')}`
}

function flower(stage: number) {
  return `<g transform="translate(193 123)">
  <ellipse cy="17" rx="27" ry="3.6" fill="#7f473a" opacity=".25"/>
  <path d="M0 0Q-1 -13 3 -23${stage >= 2 ? 'Q6 -32 0 -44' : ''}" stroke="#387557" stroke-width="3" fill="none"/>
  <path d="M0-8Q-22-5-25-24Q-4-25 0-8M1-15Q3-32 22-29Q19-11 1-15" fill="#437f57"/>
  <path d="M1-9Q-19-7-25-24M2-15Q3-32 22-29" fill="#85ad63"/>
  ${stage >= 1 ? '<path d="M3-22Q-15-22-14-40Q4-38 3-22M0-4Q11-19 23-10Q19 0 0-4" fill="#639d51"/><path d="M-14-40Q4-38 3-22M0-4Q11-19 23-10" fill="#adbf5d"/>' : ''}
  ${stage === 2 ? '<path d="M0-40Q-14-54-1-56Q10-53 0-40" fill="#ef8057"/>' : ''}
  ${stage === 3 ? `<g transform="translate(0 -45)">${Array.from({ length: 7 }, (_, i) => `<ellipse cy="-8" rx="5" ry="7" transform="rotate(${(i * 360) / 7})" stroke="#d39c57" stroke-width=".6" fill="#fff8dc"/>`).join('')}<circle r="6" fill="#f59a33"/><circle cx="-1" cy="-2" r="3" fill="#ffce5c"/></g>` : ''}
  <path d="M-16-3H16L12 14Q11 17 6 17H-7Q-11 17-12 14Z" fill="#b65b40"/>
  <path d="M-16-3H9L6 15H-11Z" fill="#dd7952"/>
  <rect x="-18" y="-7" width="36" height="8" rx="3" fill="#f19161"/>
  <path d="M-4 7Q-5 3 0 6Q5 3 4 7L0 11Z" fill="#ffe0ac"/>
 </g>`
}

// This transparent foreground is shared by the live panel and the editable design kit.
export function windowFrame(phase: Phase, days: boolean[]) {
  const night = phase === 'night'
  const cloth = night ? '#8e5363' : '#d86b51'
  const light = night ? '#bd7b79' : '#f18d64'
  return `<svg class="sill" viewBox="0 0 480 148" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <radialGradient id="wr-lamp"><stop stop-color="#fff377"/><stop offset="1" stop-color="#ffbd3e" stop-opacity="0"/></radialGradient>
 <linearGradient id="wr-paper" x2=".8" y2="1"><stop stop-color="#fff7dc"/><stop offset="1" stop-color="${night ? '#f6d8b8' : '#ffe6b9'}"/></linearGradient>
 </defs>
 <path d="M0 0H205V130H0Z" fill="url(#wr-paper)"/>
 <g opacity=".26" stroke="#e7b480">${Array.from({ length: 13 }, (_, i) => `<path d="M${6 + 16 * i} 0v130"/>`).join('')}</g>
 <path d="M201 0h10v121h-10zM209 114h271v9H209z" fill="#8e5137"/>
 <path d="M202 0h4v119h-4zM208 115h272v4H208z" fill="#e79f69"/>
 <path d="M362 0h6v114h-6zM211 64h269v5H211Z" fill="#ffedcb" opacity=".88"/>
 <path d="M480 0h-49q3 33 28 64-21 20-24 51h45Z" fill="${cloth}"/>
 <path d="M440 0q6 39 22 63-15 23-17 52h13q-1-28 9-51-13-42-10-64M474 0q-7 33-2 64l-6 51h14V0Z" fill="${light}"/>
 <path d="M455 59l25-5v10l-24 3Z" fill="#ffcb75"/>
 <path d="M0 123h480v25H0Z" fill="#e4a274"/>
 <path d="M0 124h480v8H0Z" fill="#f7c48a"/>
 <path d="M0 123h480M0 136h480M40 141h52m9 0h8m307 3h20m8-4h24" fill="none" stroke="#c37e58" stroke-width="1.3"/>
 <ellipse cx="335" cy="134" rx="85" ry="10" fill="#ad654a"/>
 <ellipse cx="335" cy="132" rx="84" ry="10" fill="#f5c184"/>
 <ellipse cx="335" cy="132" rx="77" ry="8" stroke="#bd6f42" fill="#ffe4a7" stroke-dasharray="4 3"/>
 <g transform="translate(80 106)">
 <rect y="12" width="76" height="12" rx="3" fill="#35796b"/><path d="M8 18h59" stroke="#fff1c5" stroke-width="7"/>
 <rect x="10" width="60" height="12" rx="3" fill="#cd614f"/><path d="M17 6h49" stroke="#ffdd9c" stroke-width="7"/>
 <path d="M17 5h10v14l-5-4-5 4Z" fill="#f7aa44"/></g>
 ${flower(growthStage(days.filter(Boolean).length))}
 ${lamps(days)}
 </svg>`
}

export function windowsill(phase: Phase, days: boolean[]) {
  return meadow(phase, true) + windowFrame(phase, days)
}
