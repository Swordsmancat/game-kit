import type { State } from './core/game'
import { artwork, colors, stamp } from './art'

type Point = { x: number; y: number }

export function center(point: Point): Point {
  return { x: 64 + 56 * point.x, y: 112 + 56 * point.y }
}

const sky = `<defs>
  <radialGradient id="cc-dusk" cx="15%" cy="74%" r="100%">
    <stop stop-color="#354073"/><stop offset=".52" stop-color="#202d55"/><stop offset="1" stop-color="#131d3b"/>
  </radialGradient>
  <radialGradient id="cc-mist" cx="80%" cy="20%" r="60%">
    <stop stop-color="#614a94" stop-opacity=".43"/><stop offset="1" stop-color="#402e7c" stop-opacity="0"/>
  </radialGradient>
  <pattern id="cc-tiles" patternUnits="userSpaceOnUse" width="56" height="56" x="36" y="84">
    <path d="M0 1H56M1 0V56" stroke="#99bade" opacity=".22" fill="none"/>
    <circle cx="1" cy="1" r="2.5" fill="#99bade" opacity=".5"/>
  </pattern>
  <clipPath id="cc-space"><rect x="36" y="84" width="504" height="392" rx="13"/></clipPath>
  </defs>
  <rect x="31" y="79" width="514" height="402" rx="17" fill="#0c152e" stroke="#344268"/>
  <g clip-path="url(#cc-space)">
    <rect x="36" y="84" width="504" height="392" fill="url(#cc-dusk)"/>
    <rect x="36" y="84" width="504" height="392" fill="url(#cc-mist)"/>
    <path d="M-5 403Q139 423 270 267T591 33M-5 439Q165 443 299 287T602 84" fill="none" stroke="#9ea9fd" stroke-width="49" opacity=".036"/>
    <g stroke="#adc5fa" stroke-width="1.1" fill="none" opacity=".14">
      <path d="M38 390Q260 459 531 140M97 490Q133 236 383 69" stroke-dasharray="7 6"/>
      <ellipse cx="488" cy="439" rx="113" ry="34" transform="rotate(-26 488 439)"/>
    </g>
    ${Array.from({ length: 150 }, (_, n) => {
      const x = 36 + (n * 311 + n * n * 11) % 503
      const y = 84 + (n * 37 + n * n * 47) % 389
      const color = ['#c3faff', '#f9de9d', '#d4c2ff'][n % 3]
      return n % 13 === 0
        ? `<use class="cc-star" href="#cc-twinkle" x="${x}" y="${y}" fill="${color}" style="animation-delay:-${n % 7}s"/>`
        : `<circle cx="${x}" cy="${y}" r="${.6 + n % 4 * .26}" fill="${color}" opacity="${.23 + n % 5 * .1}"/>`
    }).join('')}
    <rect x="36" y="84" width="504" height="392" fill="url(#cc-tiles)"/>
  </g>
  <rect x="36" y="84" width="504" height="392" rx="13" fill="none" stroke="#6c85ac" stroke-width="1.5"/>
  <g fill="#adbad8" text-anchor="middle" font-size="16" font-weight="600">
   ${Array.from({ length: 9 }, (_, n) => `<text x="${64 + 56 * n}" y="76">${n}</text>`).join('')}
   ${Array.from({ length: 7 }, (_, n) => `<text x="17" y="${118 + 56 * n}">${n}</text>`).join('')}
  </g>
  <path d="M10 64V76H25M19 71L25 76L19 81M5 71L10 76L15 71" stroke="#80e6f5" stroke-width="1.8" fill="none" stroke-linejoin="round"/>`

function planets(s: State, groups: Map<number, number[]>): string {
  return s.stars.map((star, i) => {
    const { x, y } = center(star)
    const count = groups.get(star.y * 9 + star.x)?.length ?? 0
    const occupied = star.x === s.ship.x && star.y === s.ship.y
    const stage = s.order.indexOf(i)
    const active = stage === s.ship.delivered
    const signed = stage >= 0 && stage < s.ship.delivered
    const tint = active ? 'var(--hot)' : signed ? '#83f6bc' : colors[i]!
    const crowded = count > 3
    const scale = crowded ? .27 : occupied ? .38 : count ? .42 : .5
    const dy = crowded ? 0 : count || occupied ? -6 : 0
    const badge = stage < 0 ? '' : `<g transform="translate(-18 -17)">
      <circle r="10.5" fill="${tint}" stroke="#1d2044" stroke-width="2"/>
      ${signed ? stamp('check', 0, 0, 1) : `<text text-anchor="middle" y="5.5" font-size="16" font-weight="900" fill="#16203c">${stage + 1}</text>`}
      </g>`
    return `<g transform="translate(${x} ${y})" color="#11243b">
      ${active ? `<rect x="-27" y="-27" width="54" height="54" rx="11" fill="#ffb354" fill-opacity=".14" stroke="var(--hot)" stroke-width="2.5"/>
        <circle class="cc-goal" fill="none" stroke="var(--hot)" stroke-width="2" stroke-dasharray="4 5" r="30"/>
        ${star.y > 0 ? '<path class="cc-beacon" d="M-7-43H7L0-33Z" fill="#ffcc77" stroke="#443353" stroke-width="2"/>' : ''}` : ''}
      <g class="cc-world cc-world-${i}" opacity="${s.options[i]!.inside ? 1 : .52}">
        <circle cx="${occupied ? -5 : 0}" cy="${dy}" r="${scale * 45}" fill="${colors[i]}" fill-opacity=".3" stroke="${colors[i]}" stroke-width="1.5"/>
        ${stamp(`i${i}`, occupied ? -5 : 0, dy, scale)}
      </g>${badge}</g>`
  }).join('')
}

function projections(s: State, groups: Map<number, number[]>): string {
  let ghosts = ''
  for (const group of groups.values()) {
    const landing = s.options[group[0]!]!
    const { x, y } = center(landing)
    const occupied = s.stars.some(star => star.x === landing.x && star.y === landing.y)
      || (s.ship.x === landing.x && s.ship.y === landing.y)
    const n = group.length
    const ring = occupied && n > 3
    const columns = occupied ? 3 : n > 4 ? 3 : 2
    const distance = occupied ? 18 : n > 4 ? 17 : 24
    const radius = ring ? 7.5 : occupied || n > 4 ? 8.5 : n > 1 ? 11.5 : 16
    ghosts += `<g transform="translate(${x} ${y})">`
    for (const [index, id] of group.entries()) {
      const row = Math.floor(index / columns)
      const angle = index / n * Math.PI * 2 - 1.4
      const size = Math.min(columns, n - row * columns)
      const dx = ring ? 20 * Math.cos(angle) : (index % columns - (size - 1) / 2) * distance
      const dy = ring ? 20 * Math.sin(angle) : occupied ? 18 : (row - (Math.ceil(n / columns) - 1) / 2) * distance
      ghosts += `<g transform="translate(${dx} ${dy})"><g class="cc-ghost cc-ghost-${id}">
        <circle r="${radius}" fill="#0b1530" stroke="${colors[id]}" stroke-width="1.6" stroke-dasharray="3 2"/>
        ${stamp(`i${id}`, 0, 0, radius / 53)}</g></g>`
    }
    ghosts += '</g>'
  }
  return ghosts
}

function flight(s: State, groups: Map<number, number[]>): string {
  const { ship } = s
  const onStar = s.stars.some(star => star.x === ship.x && star.y === ship.y)
  const count = groups.get(ship.y * 9 + ship.x)?.length ?? 0
  const loc = center(ship)
  const x = loc.x + (onStar ? 8 : 0)
  const y = loc.y + (onStar ? (count ? 2 : 9) : count ? -6 : 0)
  const from = s.reversed ?? s.history[s.history.length - 1]
  const origin = from ? center(from) : loc
  const dx = origin.x - x
  const dy = origin.y - y
  const angle = Math.atan2(ship.vy, ship.vx) * 180 / Math.PI
  const coast = s.options[6]!
  const length = Math.hypot(ship.vx, ship.vy) * 56
  const trail = length ? `<g transform="rotate(${angle})">
    <path d="M-42 0H${length - 15}" stroke="${coast.inside ? 'var(--main)' : 'var(--hot)'}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="5 6"/>
    <path d="M${length - 23} -5l8 5-8 5" stroke="var(--main)" stroke-width="3" fill="none" stroke-linejoin="round"/>
    </g>` : ''
  const via = s.reversed?.via ?? ship.via
  const planet = via === null ? null : s.stars[via]
  const source = planet ? center(planet) : origin
  const arrival = from && !s.reversed && from.delivered < ship.delivered
  const burst = from ? `<g transform="translate(${source.x} ${source.y})" stroke="${s.reversed ? 'var(--alt)' : colors[via!]}">
    <circle class="cc-wave" r="23" stroke-width="2" fill="none"/>
    <circle class="cc-wave cc-late" r="23" stroke-width="1.5" fill="none"/></g>` : ''
  const orientation = ship.vx || ship.vy ? angle : -20
  const scale = count > 3 ? .29 : onStar ? .4 : count ? .45 : .51
  return `<g clip-path="url(#cc-space)">
    ${burst}
    <g transform="translate(${loc.x} ${loc.y})">${trail}</g>
    <g transform="translate(${x} ${y})">
      <g class="${from ? 'cc-flight' : ''}" style="--dx:${dx}px;--dy:${dy}px;--bend-x:${dy * .13}px;--bend-y:${-dx * .13 - 5}px">
        <g class="cc-bend"><g transform="rotate(${orientation})">${stamp('rocket', 0, 0, scale)}</g></g>
      </g>
    </g>
    ${arrival ? `<g transform="translate(${loc.x} ${loc.y})">
      <g class="cc-post"><g transform="translate(14 0)">${stamp('mail', 0, 0, .34)}</g></g>
      <g class="cc-parcel">${stamp('box', 0, 0, .3)}</g></g>` : ''}
    </g>`
}

export function board(s: State, flying: boolean): string {
  const groups = new Map<number, number[]>()
  let hints = ''
  if (flying) {
    for (const [i, option] of s.options.entries()) {
      if (!option.inside) continue
      const index = option.y * 9 + option.x
      const group = groups.get(index)
      if (group) group.push(i)
      else groups.set(index, [i])
      const { x, y } = center(option)
      const here = center(s.ship)
      hints += `<g class="cc-hint cc-hint-${i}" fill="none" stroke="${colors[i]}">
        <path d="M${here.x} ${here.y}L${x} ${y}" stroke-width="2" stroke-dasharray="5 5"/>
        <rect x="${x - 25}" y="${y - 25}" width="50" height="50" rx="12" stroke-width="2.5"/>
        </g>`
    }
  }
  return `<svg class="cc-sky" width="576" height="560" viewBox="0 0 576 560" aria-hidden="true">
    ${artwork}${sky}${hints}${planets(s, groups)}${flight(s, groups)}${projections(s, groups)}
    </svg>`
}
