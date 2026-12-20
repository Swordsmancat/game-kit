import { colors } from './art'
import type { State } from './core/game'
import type { Route, Sky } from './core/orbit'
import { gate, origin } from './core/orbit'

export const seals = [
  '<path d="M0-7 2-2 8 0 2 2 0 7-2 2-8 0-2-2Z"/>',
  '<circle r="5.6" fill="none" stroke="currentColor" stroke-width="3.5"/>',
] as const

function parcel(i: 0 | 1): string {
  const color = colors[i]
  const shade = i === 0 ? '#c46643' : '#3596ad'
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <g class="cd-jet">
      <path d="M-18-12-40-10-35-6-75-1-45 4-50 10-19 12Z" fill="url(#cd277-flame)"/>
      <path d="M-20-6-53 0-20 7Z" fill="#fff6c7"/>
    </g>
    <g stroke="#10152e" stroke-width="3.5">
      <path d="M-9-14-26-25-30-22-25-6V7L-30 21-26 25-9 14Z" fill="${color}"/>
      <path d="M-32-9H-20V9H-32Z" fill="#8896bf"/>
      <path d="M-24-11Q-22-16-16-16H13Q22-16 28 0Q22 16 13 16H-16Q-22 16-24 11Z" fill="#f8eed7"/>
      <path d="M10-12Q22-12 25 0Q22 12 10 12Z" fill="#577099"/>
      <path d="M-20-18H11V21H-20Z" fill="${shade}"/>
      <rect x="-20" y="-21" width="32" height="37" rx="4" fill="${color}"/>
    </g>
    <path d="M-18-9H10M-4-19V14" stroke="#fff5d4" stroke-width="5"/>
    <path d="M-16-16H-11" stroke="#fffee6" stroke-width="2.6"/>
    <path d="M16-7Q19-6 20-3" stroke="#c6ffff" stroke-width="3" fill="none"/>
    <g transform="translate(-4 1)"><circle r="10" fill="#182044"/><g color="${color}" fill="${color}">${seals[i]}</g></g>
  </g>`
}

function dock(y: number, i: 0 | 1, ready: boolean, closing: boolean): string {
  const tint = colors[i]
  const sign = ready
    ? '<path d="M-7-1-2 5 8-6" stroke="#0e2940" fill="none" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>'
    : `<g color="${tint}" fill="${tint}">${seals[i]}</g>`
  return `<g transform="translate(${gate} ${y})">
    <use href="#cd277-boulder" transform="translate(74 0) rotate(${i ? 18 : -12}) scale(1.04 .88)"/>
    <path d="M39-21 62-15 61 16 39 24Z" stroke="#10172e" stroke-width="4" fill="#687aa0"/>
    <path d="M34-19H52V19H34Z" fill="#314067" stroke="#10172e" stroke-width="4"/>
    <path d="M-6-21H33V21H-6Z" fill="${ready ? '#244560' : '#151e39'}" stroke="#10172e" stroke-width="4"/>
    <path d="M-1-15V15" stroke="${tint}" stroke-dasharray="3 4" stroke-width="3.5" opacity=".85"/>
    ${[-1, 1].map(direction => `<g transform="scale(1 ${direction})"><g class="${closing ? 'cd-clasp' : ''}">
      <path d="M-14 16H22L30 8 43 10 37 27 25 32H-6L-14 26Z" fill="${tint}" stroke="#11172f" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-7 21H17" stroke="#fff4d5" stroke-width="3" stroke-linecap="round"/>
      <path d="M-3 28H23L33 23" fill="none" stroke="#151833" opacity=".32" stroke-width="3"/>
    </g></g>`).join('')}
    <circle cx="32" r="15" fill="${ready ? '#b6ffce' : '#202c4b'}" stroke="#0f1931" stroke-width="4"/>
    <g transform="translate(32 0)">${sign}</g>
    <g transform="translate(66 0)" color="${tint}" fill="${tint}">${seals[i]}</g>
    ${ready ? `<g class="cd-beacon" fill="#edffbb"><path d="M13-35 18-46 22-35ZM-10-32-18-44-5-37ZM-10 32-18 44-5 37Z"/></g>` : ''}
    ${closing ? `<g class="cd-pop" fill="#fff1ae"><path d="M0-46 6-18 39-39 21-9 57 0 21 9 39 39 6 18 0 46-8 17-46 35-21 6-53 0-21-7-46-35-8-17Z"/><use href="#cd277-glint" x="-46" y="-24"/><use href="#cd277-glint" x="-32" y="30"/></g>` : ''}
  </g>`
}

function line(path: Route, target: number, i: 0 | 1, flight: 'idle' | 'return' | 'received'): string {
  const tint = colors[i]
  const d = 'M' + path.points.map(p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')
  const { x, y } = path.tip
  let warning = ''
  if (path.hit === 'rock' || path.hit === 'edge') {
    warning = `<g transform="translate(${x} ${y})"><circle r="15" fill="#3b203d" stroke="#fa657c" stroke-width="2.5"/>
      <path d="M-6-6 6 6M-6 6 6-6" stroke="#ff8791" stroke-width="5.5" stroke-linecap="round"/></g>`
  } else if (path.hit === 'miss') {
    warning = `<g transform="translate(${x - 9} ${y}) scale(1 ${y < target ? 1 : -1})">
      <circle r="10" fill="#1b2341" stroke="${tint}" stroke-width="3"/>
      <path d="M-4-2 0 3 4-2" fill="none" stroke="${tint}" stroke-width="2.8" stroke-linecap="round"/></g>`
  }
  const moving = flight === 'idle' ? '' : `<g class="cd-flying cd-${flight}" style="offset-path:path('${d}')"><g transform="scale(.76)">${parcel(i)}</g></g>`
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${d}" stroke="#151933" stroke-width="8"/>
      <path d="${d}" stroke="${tint}" stroke-width="9" opacity=".15"/>
      <path d="${d}" stroke="${tint}" stroke-width="4.5" stroke-dasharray="${i === 0 ? '11 10' : '5 10'}" class="cd-threads"/>
    </g>${warning}${moving}`
}

export function chartArt(sky: Sky, event: State['event'] | null): string {
  const { chart, stars, paths } = sky
  const flight = event?.kind === 'return' || event?.kind === 'received' ? event.kind : 'idle'
  const lanes = [0, 1] as const
  return `<g>
    ${chart.rails.map((rail, i) => {
      const y = stars[i]!
      const travel = event?.kind === 'shift' && event.column === i ? event.from - y : 0
      return `<g transform="translate(${rail.x} 0)">
        <path d="M0 ${rail.slots[0]}V${rail.slots.at(-1)}" stroke="#a58cde" stroke-width="4" opacity=".5" stroke-dasharray="4 7"/>
        ${rail.slots.map(slot => slot === y ? '' : `<g transform="translate(0 ${slot})">
          <circle r="20" stroke="#ba9ee6" stroke-width="2.4" stroke-dasharray="5.2 4.47" fill="#302951"/>
          <path d="M-7 0H7M0-7V7" stroke="#f2defe" stroke-width="4" stroke-linecap="round"/>
        </g>`).join('')}
        <g transform="translate(0 ${y})"><g ${travel ? `class="cd-shift" style="--slide:${travel}px"` : ''}>
          <circle r="66" fill="url(#cd277-shine)"/>
          <ellipse rx="46" ry="17" stroke="#c59aff" fill="none" stroke-width="2.5" transform="rotate(-23)" opacity=".9"/>
          <use href="#cd277-stone"/>
          <g transform="rotate(-23)">
            <path d="M-46 0C-46 23 46 23 46 0" stroke="#ead6ff" stroke-width="2.3" fill="none"/>
            <circle cx="35" cy="11" r="3.6" fill="#fff7dc"/>
          </g>
          <use href="#cd277-glint" x="-24" y="-22" fill="#fffbe1"/>
        </g></g>
      </g>`
    }).join('')}
    ${lanes.map(i => `<use href="#cd277-boulder" transform="translate(-3 ${chart.launch[i]}) rotate(${i === 0 ? -9 : 13})"/>
      ${dock(chart.ports[i], i, paths[i].hit === 'port', flight === 'received')}`).join('')}
    ${lanes.map(i => line(paths[i], chart.ports[i], i, flight)).join('')}
    ${lanes.map(i => `<g transform="translate(${origin} ${chart.launch[i]})"><g class="cd-pod-${flight}">${parcel(i)}</g></g>`).join('')}
  </g>`
}
