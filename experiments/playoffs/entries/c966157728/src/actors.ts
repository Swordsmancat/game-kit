import type { Mask, State } from './core/game'
import { mask } from './faces'

const player = `
  <path d="M-33-28Q-74-60-107-36Q-78-42-67-17Q-54-3-34-11" fill="#e23e59"/>
  <path d="M-47-21Q-90-35-90 4L-78-3Q-56 13-39-10Z" fill="#b62650"/>
  <path fill="#301832" d="M-32-32Q-72-49-49-72Q-28-92-10-64Q22-67 34-43Q65-32 42-1L-40 12Q-69-5-56-27Z"/>
  <path fill="#6b3452" stroke="none" d="M-51-55Q-43-76-23-65Q-43-65-51-55M-35-51Q9-73 25-43Q3-56-35-41Z"/>
  <path fill="#f5716b" d="M-50-43Q-35-61-10-57L-8-49Q-28-51-44-36Z"/>
  <path d="M-61-31L-18-59" fill="none" stroke="#ffd677" stroke-width="5"/>
  <use href="#mt-rose" transform="translate(-46 -42) scale(.7)"/>
  <path fill="#ffb182" d="M-38-3C-59-19-56 18-35 15L35 13C55 14 57-18 36-4Z"/>
  <path fill="#ffdb9f" d="M-38-18Q-39 37 4 40Q43 37 39-20L3-46Z"/>
  <path fill="#301832" d="M-41 1Q-31-10-30-26Q-9-8 12-17L5-27Q20-13 32-16L40-3L43-32L6-49Q-58-57-41 1Z"/>
  <g fill="#c3524f" stroke="none">
    <path d="M4-15L8-8L4-4L0-8Z"/>
    <ellipse cx="-23" cy="13" rx="8.5" ry="4.8" fill="#fb907c"/><ellipse cx="28" cy="13" rx="7" ry="4.5" fill="#fb907c"/>
  </g>
  <path d="M-23-4Q-15-9-10-6M15-6Q21-10 26-5" stroke-width="3.5" fill="none"/>
  <g fill="#281934" stroke="none"><ellipse cx="-13" cy="4" rx="5" ry="7.5"/><ellipse cx="21" cy="4" rx="5" ry="7.5"/></g>
  <g fill="#fffada" stroke="none"><circle cx="-11" cy="1" r="2"/><circle cx="23" cy="1" r="2"/></g>
  <path fill="#a3354f" stroke-width="3" d="M-4 18Q5 21 14 17Q9 35-4 18Z"/>
  <path d="M2 23Q5 25 9 22" stroke="#ff94a0" stroke-width="3"/>
`

function sleeves(dark: boolean, flip: boolean): string {
  const jacket = dark ? '#362441' : '#2f9695'
  const cuff = dark ? '#97728c' : '#ffdc89'
  return `<g transform="scale(${flip ? -1 : 1} 1)">
    <path fill="${dark ? '#281d34' : '#ffd59c'}" d="M-72 41Q-93 48-94 26Q-90 21-87 30L-84 32Q-90 20-84 19L-71 31L-73 23Q-65 20-62 39Z"/>
    <path fill="${jacket}" d="M-16 35Q-39 34-59 31L-76 44Q-84 64-68 87L-36 62L-21 63Z"/>
    <path d="M-58 32Q-66 73-39 65Q-64 80-72 87Q-85 61-74 37L-62 28Z" fill="${cuff}"/>
    <path d="M-68 39Q-73 61-66 73" stroke="${dark ? '#4c385a' : '#e27a54'}" fill="none" stroke-width="3"/>
    <path fill="${dark ? '#281a35' : '#eb6d54'}" d="M-16 85L-34 110Q-49 101-52 113Q-48 122-20 121L-1 100Z"/>
  </g>`
}

function costume(dark: boolean): string {
  const edging = dark ? '#846287' : '#f9ce79'
  return `<g stroke="#28172e" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round">
    <path d="M24 62Q73 67 73 100L56 89Q49 108 71 115Q29 118 22 75Z" fill="${dark ? '#453053' : '#d14855'}"/>
    ${sleeves(dark, false)}${sleeves(dark, true)}
    <path fill="${dark ? '#392646' : '#21797f'}" d="M-31 33L-27 70Q-33 91-53 96Q-41 107-19 104L0 113L21 104Q37 110 50 98Q36 89 27 70L31 34Z"/>
    <path fill="${dark ? '#291c3b' : '#51c6b3'}" stroke="none" d="M-25 39L1 60L16 52L-2 73L-26 96L-38 95Q-21 80-25 39Z"/>
    <path fill="none" d="M-39 95L0 105L39 95M-24 36L3 58M25 36L-14 69" stroke="${edging}" stroke-width="5.5"/>
    <path d="M-28 65Q-10 72 28 65V77Q-4 83-29 77Z" fill="${dark ? '#443457' : '#dd4861'}"/>
    <path d="M-10 72L0 62L10 72L0 82Z" fill="${edging}"/>
    <path d="M-5 85L0 96L5 85" fill="none" stroke="${edging}" stroke-width="3"/>
  </g>`
}

function shade(face: Mask): string {
  return `<g transform="translate(561 202) scale(-1 1)">${costume(true)}${mask(face, 0, -1, 1.46, true)}</g>`
}

const poses = {
  wolf: { angle: -19, lift: -17 },
  lamb: { angle: 14, lift: 6 },
  owl: { angle: 8, lift: -21 },
}

export function actors(s: State): string {
  const last = s.last
  const pose = poses[s.shadow]
  const matched = last && last.earned > 0
  return `
    <ellipse cx="236" cy="325" rx="72" ry="8" fill="#391930" opacity=".66"/>
    <ellipse cx="561" cy="325" rx="75" ry="8" fill="#2d1930" opacity=".8"/>
    <g transform="translate(236 202)" stroke="#28172e" stroke-width="4.3" stroke-linecap="round" stroke-linejoin="round">
      <g class="${last ? 'mt-bow' : ''}" style="--twist:${matched ? pose.angle : -10}deg;--lift:${matched ? pose.lift : 3}px">
        ${costume(false)}<g class="mt-breathe">${player}</g>
      </g>
    </g>
    <g class="${last ? 'mt-arrive' : ''}">${shade(s.shadow)}</g>
    ${last ? `<g class="mt-old" style="--partner:${matched ? -poses[last.partner].angle : 12}deg">${shade(last.partner)}</g>
      <g class="mt-fly" style="--twist:${matched ? pose.angle : -10}deg;--lift:${matched ? pose.lift : 3}px">${mask(s.shadow, 236, 200, 1.36)}</g>` : ''}
    ${matched ? `<g class="mt-cheer">
      <use href="#mt-rose" transform="translate(308 276) rotate(26) scale(1.44)"/>
      ${last.earned === 2 ? '<use href="#mt-rose" transform="translate(488 276) rotate(-25) scale(1.44)"/>' : ''}
      <use href="#mt-star" transform="translate(155 214) scale(2)"/>
      <use href="#mt-star" transform="translate(646 172) scale(2)"/>
      <use href="#mt-star" transform="translate(295 193) scale(1.8)"/>
    </g>` : ''}`
}
