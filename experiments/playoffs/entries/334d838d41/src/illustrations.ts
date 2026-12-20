// Shared paint and silhouettes, all lit from the upper left.
const colors = (list: string) => {
  const stops = list.split(' ')
  return stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="#${c}"/>`).join('')
}

export function wash(name: string, palette: string, radial = false): string {
  const tag = radial ? 'radialGradient' : 'linearGradient'
  const geometry = radial ? 'cx=".36" cy=".28" r=".75"' : 'x2=".08" y2="1"'
  return `<${tag} id="pc-${name}" ${geometry}>${colors(palette)}</${tag}>`
}

const sparkle = `<path id="pc-flash" fill="#fffbd0" d="M0-12C1-3 2-2 9 0C2 1 1 3 0 12C-1 3-3 1-9 0C-3-2-1-3 0-12"/>`

function bead(gold: boolean): string {
  const id = gold ? 'gold' : 'white'
  return `${wash(id, gold ? 'ffffef fff897 ffda50 ff992f ffc052' : 'ffffff fff9fb e1faff b3bef7 82dbdf', true)}
  <g id="pc-${id}Pearl">
    <circle r="19" fill="url(#pc-${id})" stroke="${gold ? '#a34e22' : '#40447d'}" stroke-width="2"/>
    <path d="M-17 0A17 17 0 0 1 11-13" stroke="#fffff8" stroke-width="2" fill="none"/>
    <path d="M-14 8Q-3 22 13 10Q-1 19-14 8" fill="${gold ? '#fff995' : '#ffe6fb'}"/>
    <ellipse cx="-7" cy="-8" rx="6" ry="4" transform="rotate(-30 -7 -8)" fill="white"/>
    <circle cx="1" cy="-11" r="2.1" fill="#fff"/>
  </g>`
}

function scallop(gold: boolean): string {
  const id = gold ? 'amber' : 'lilac'
  const rim = gold ? '#fff098' : '#fbe5ff'
  const ridge = gold ? '#ef9547' : '#7763b9'
  const shade = gold ? '#92432d' : '#392d6b'
  const shell = 'M-45 15Q-71-6-68-25Q-67-34-58-36Q-61-53-44-55Q-40-70-23-68Q-15-81-1-78Q13-81 22-68Q38-70 44-55Q60-53 58-36Q71-32 68-18Q64 1 46 16L0 30Z'
  const ridges = [-1, 1].map(sign => `<g transform="scale(${sign} 1)">
    <path fill="${ridge}" opacity=".7" d="M-22-67Q-19-40-5 12Q-27-45-22-67M-44-54Q-36-40-15 10Q-47-40-44-54M-58-35Q-51-22-27 9Q-56-20-58-35"/>
    <path fill="${rim}" opacity=".72" d="M-18-62Q-17-37-4-1Q-12-43-13-65Q-16-68-18-62M-39-50Q-35-38-19-16Q-32-45-33-56Q-39-59-39-50M-53-32L-38-13Q-52-37-49-43Q-55-41-53-32"/>
    <path d="M-59-24Q-56-21-54-21M-50-45L-48-42M-35-61L-33-62M-28-53L-27-51M-10-71Q-6-74-3-73" stroke="${rim}" stroke-width="3" fill="none"/>
    <path fill="${shade}" opacity=".45" d="M-62 12L-55 28L-36 41L-48 12ZM-43 17L-28 44L-14 47L-26 18Z"/>
  </g>`).join('')
  return `${wash(`${id}-fan`, gold ? 'fffdad ffbe5d fc8056 be4348' : 'ffdefc bfa3ff 9683ee 5249a4')}
  ${wash(`${id}-lip`, gold ? 'fff897 ffb13f f07139 9c382d' : 'ffe6fa c798f7 9566dc 48378d')}
  <g id="pc-${id}-lid">
    <path d="${shell}" stroke="#102945" stroke-width="6" fill="url(#pc-${id}-fan)"/>
    <path d="${shell}" stroke="${rim}" stroke-width="2.8" fill="none"/>
    ${ridges}
    <path fill="${rim}" opacity=".33" d="M-64-17Q-34-42 1-39T64-17Q24 9-64-17"/>
    <path d="M-65-11Q-8-44 65-11L45 19H-49Z" fill="${shade}" opacity=".45"/>
  </g>
  <g id="pc-${id}-base">
    <path d="M-68 10Q-66 31-53 35Q-49 44-36 45Q-25 54-17 52Q-3 59 14 54Q27 56 37 46Q52 46 55 35Q68 28 68 9Z" stroke="#10283f" stroke-width="5" fill="url(#pc-${id}-lip)"/>
    <path d="M-52 27Q-51 32-46 36M-34 34L-27 44M-13 35L-10 48M12 36L10 48M32 33L28 44M52 27L46 36" stroke="${shade}" stroke-width="3" fill="none" opacity=".65"/>
    <path d="M-45 31Q-28 39 3 38Q35 38 49 30" stroke="${rim}" stroke-width="3" opacity=".68" fill="none"/>
    <path d="M-68 11C-67-23 63-23 68 10C69 40-66 45-68 11Z" stroke="${shade}" stroke-width="3.6" fill="url(#pc-mouth)"/>
    <path d="M-67 10C-65-20 64-20 67 10C68 40-66 42-67 10Z" stroke="${rim}" stroke-width="4.6" fill="none"/>
    <path d="M-55 10Q-35 32 50 15Q-5 35-55 10" fill="#ff9f94"/>
    <ellipse cy="16" rx="42" ry="9" opacity=".6" fill="#47234a"/>
  </g>`
}

const predator = `${wash('coral', 'ffcf66 ff8c4a ff534d c83a52')}
  <g id="pc-star">
    <path d="M-16-16C-7-29-7-48 3-48C16-48 12-23 22-18C30-15 50-18 51-9C53 0 32 5 29 14C28 22 39 39 31 43C22 48 10 31 1 30C-7 30-21 48-29 42C-37 37-24 20-27 13C-31 5-52 2-50-8C-48-18-24-11-16-16Z" fill="url(#pc-coral)" stroke="#41273e" stroke-width="5"/>
    <path d="M-44-9Q-19-7-14-14C-7-21-6-39 2-42M25-13Q39-12 45-10M-25 21L-28 31" stroke="#ffe295" stroke-width="4" fill="none"/>
    <g fill="#ffe17c" stroke="#e5794a" stroke-width="1.5"><circle cy="-17" r="4"/><circle cx="2" cy="-27" r="3"/><circle cx="3" cy="-35" r="2"/>
    ${[-1, 1].map(v => `<g transform="scale(${v} 1)"><circle cx="26" cy="-4" r="3"/><circle cx="35" cy="-6" r="2"/><circle cx="17" cy="21" r="3.4"/><circle cx="22" cy="29" r="2.4"/></g>`).join('')}</g>
    <g fill="#3c2035"><ellipse cx="-10" cy="1" rx="4.4" ry="6.5"/><ellipse cx="11" cy="1" rx="4.4" ry="6.5"/></g>
    <g fill="#fffef5"><circle cx="-11" cy="-1" r="1.6"/><circle cx="10" cy="-1" r="1.6"/></g>
    <path d="M-17-10L-7-7M18-10L8-7" fill="none" stroke="#56293a" stroke-width="3.5"/>
    <path d="M-6 11Q1 8 8 11Q3 24-6 11" fill="#512035" stroke="#512035" stroke-width="3"/>
    <path d="M-4 11L-1 15L1 11M2 11L4 15L6 11" fill="#fffee7"/>
    <path d="M-22 9h6M17 9h6" stroke="#ffb2a3" stroke-width="4"/>
  </g>`

const basket = `${wash('basket', 'ffcf66 e48445 9c4832')}
  <g id="pc-basket">
    <path d="M-31 4Q-32-40 0-42Q32-42 31 4" stroke="#512f30" stroke-width="10" fill="none"/>
    <path d="M-31 4Q-32-40 0-42Q32-42 31 4" stroke="#f2aa61" stroke-width="5" fill="none"/>
    <path d="M-39-8L-28 26Q0 36 28 26L39-8Z" stroke="#382335" stroke-width="4" fill="url(#pc-basket)"/>
    <path d="M-15 0L-12 29M0 3V29M15 0L12 29M-34 7Q0 18 34 7M-30 17Q0 28 30 17" fill="none" stroke="#7a412f" stroke-width="3"/>
    <ellipse cy="-8" rx="39" ry="11" fill="#62333b" stroke="#432936" stroke-width="9"/>
    <ellipse cy="-8" rx="39" ry="11" fill="#62333b" stroke="#ffc15c" stroke-width="4"/>
  </g>`

export const artwork = wash('mouth', '612955 953f69 df7074 c74e68') + sparkle
  + bead(false) + bead(true) + scallop(false) + scallop(true) + predator + basket
