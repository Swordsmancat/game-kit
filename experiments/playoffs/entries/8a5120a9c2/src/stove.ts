import type { State } from './core/game'
import { portrait, sauces, spice, type Guest } from './art'
import { star, names } from './shop'

const slots = [
  [93, 80, -14], [167, 69, 6], [241, 80, 16],
  [93, 125, 16], [167, 134, -7], [241, 125, -11],
] as const

function dumpling(i: number, start: number, load: number) {
  const [x, y, angle] = slots[i]!
  const fresh = i >= start && i < load
  const delay = (i - start) * 85
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    ${i < load ? `<ellipse cy="12" rx="33" ry="10" fill="#2a4944" opacity=".52"/>
    <g ${fresh ? `class="dp-drop" style="animation-delay:${delay}ms"` : ''}><use href="#dp-dough"/></g>
    ${fresh ? `<path class="dp-splash" style="animation-delay:${delay+230}ms" fill="none" stroke="#fffae1" stroke-width="4" stroke-linecap="round" d="m-30-1-6-6m9 0-2-8M31 1l7-6m-10-1 3-7"/>` : ''}` : `
    <path fill="#38605a" fill-opacity=".47" stroke="#ffeac4" stroke-width="2" stroke-dasharray="5 4" opacity=".82" d="M-32 4Q-28-18 0-18T32 4Q25 19 0 18T-32 4Z"/>`}
  </g>`
}

function pot(s: State) {
  const start = s.last.kind === 'pick' ? s.load - s.last.guest.size : s.load
  const boiling = s.last.kind === 'cook'
  return `<svg aria-hidden="true" class="dp-pot ${boiling ? 'dp-boil' : ''}" viewBox="0 0 334 218">
    <defs>
      <linearGradient id="dp-iron" x2="0" y2="1"><stop stop-color="#af9680"/><stop offset=".35" stop-color="#594041"/><stop offset=".74" stop-color="#35232c"/><stop offset="1" stop-color="#91513a"/></linearGradient>
      <linearGradient id="dp-water" x2=".2" y2="1"><stop stop-color="#3f7166"/><stop offset=".65" stop-color="#73998a"/><stop offset="1" stop-color="#aac5a0"/></linearGradient>
      <linearGradient id="dp-skin" x2="0" y2="1"><stop stop-color="#fffef0"/><stop offset=".65" stop-color="#ffedb5"/><stop offset="1" stop-color="#e69f55"/></linearGradient>
      <g id="dp-dough" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-32 6Q-28 0-25-5q4-12 12-10 6-7 13-4 7-4 13 3 7-2 11 9L33 4Q27 20 2 20T-32 6Z" fill="url(#dp-skin)" stroke="#774533" stroke-width="2.5"/>
        <path d="M-30 6Q-8-3 4-1T31 4Q21 19 0 18T-30 6" fill="#ffe9ae"/>
        <path d="M-30 6q9 1 13-8 6 5 11-4 5 3 12-1 6 7 11 4 5 7 13 7M-16-3l-2-7M-6-6l-2-9M6-7l-2-8M17-3l-2-8" fill="none" stroke="#c78949" stroke-width="2"/>
        <path d="M-16 7q10 5 20 2M-8-16l4-1m13 2 3 3" fill="none" stroke="#ffffeb" stroke-width="3"/>
      </g>
    </defs>
    <ellipse cx="167" cy="171" rx="139" ry="30" fill="#2a161b" opacity=".72"/>
    <path d="M95 212Q95 163 167 163T239 212Z" stroke="#2c171b" stroke-width="4" fill="#30181c"/>
    <g class="dp-fire" fill="#f55826">
      <path d="M111 211q-6-12 4-22 4 9 11 9-3-17 9-25 0 11 12 14 3-15 20-22-2 11 12 22 9-11 22-12-7 10 4 25l12-12q-3 11 5 23Z"/>
      <path fill="#ffbd42" d="M128 211q-6-9 5-17l13 9q-4-12 10-24 14 9 12 20l15-8 4 12 12-7 8 15Z"/>
    </g>
    <path fill="none" stroke="#2e1d24" stroke-width="16" d="M41 78Q-4 68 10 101q5 14 32 14M293 78q45-10 31 23-5 14-32 14"/>
    <path fill="none" stroke="#ac7c61" stroke-width="3" d="M41 74Q-1 64 7 96M293 74q42-10 34 22"/>
    <path d="M29 99Q30 197 167 197T305 99Z" fill="url(#dp-iron)" stroke="#291b23" stroke-width="4"/>
    <path d="M67 158Q103 191 167 188t91-25" fill="none" stroke="#bb6b46" stroke-width="2"/>
    <ellipse class="${s.load===6?'dp-full':''}" cx="167" cy="101" rx="140" ry="81" fill="url(#dp-iron)" stroke="${s.load===6?'#ffd259':'#341e22'}" stroke-width="5"/>
    <ellipse cx="167" cy="100" rx="130" ry="73" fill="url(#dp-water)" stroke="#301f20" stroke-width="4"/>
    <path d="M40 99q8-60 113-68m41 1q79 7 96 48M52 136q32 34 111 39m41-2 22-5" fill="none" stroke="#ffebb1" stroke-width="3.5" stroke-linecap="round" opacity=".68"/>
    <g fill="none" stroke="#fffee0" stroke-width="2.2" opacity=".8">
      <circle cx="61" cy="109" r="3"/><circle cx="51" cy="101" r="5"/><circle cx="129" cy="93" r="3"/><circle cx="181" cy="103" r="4"/><circle cx="281" cy="100" r="5"/><circle cx="202" cy="53" r="3"/><circle cx="209" cy="61" r="2"/><circle cx="96" cy="147" r="3"/>
      <path d="M111 56q12-8 24-9m90 104q-12 6-22 6m-68-53q11-5 22-4"/>
    </g>
    ${slots.map((_,i)=>dumpling(i,start,s.load)).join('')}
    <g class="dp-steam" stroke="#fff4ca" stroke-width="6" stroke-linecap="round" fill="none">
      <path d="M66 52q-19-10-4-23t-2-22M264 58q21-12 8-25t3-23"/>
      ${boiling ? '<path d="M113 126q-25-18 1-39t-7-41M221 133q20-21-3-39t5-40M162 102q20-18-3-28t7-34"/>' : ''}
    </g>
  </svg>
  <div class="dp-load ${s.load===6?'dp-golden':''}">锅内 <b>${s.load}</b> / 6 只</div>`
}

function bowl(g?: Guest, served = false) {
  const sauce = g && sauces[g.sauce]
  return `<div class="dp-place${served?' dp-leaving':''}">
    ${g ? portrait(g) : ''}
    <svg class="dp-bowl" viewBox="0 0 98 60" aria-hidden="true">
      <ellipse cx="48" cy="52" rx="45" ry="7" fill="#4c201c" opacity=".6"/>
      <g stroke="#522b28" stroke-width="2.4">
        <rect x="23" y="44" width="37" height="10" rx="4" fill="#b3bda1"/>
        <path d="M3 15Q7 50 41 50T79 15Z" fill="#fcf1cd"/>
        <path d="M6 25q35 16 70 0M14 37q24 14 54 0" stroke="#37757a" fill="none"/>
        <ellipse cx="41" cy="15" rx="38" ry="11" fill="#97b1a3"/>
        <ellipse cx="41" cy="16" rx="34" ry="8" fill="#d8d6b7" stroke="#fff5d6"/>
        ${served?'<use href="#dp-dough" transform="translate(41 10) scale(.7)"/>':''}
      </g>
      ${sauce ? `<g class="dp-dish"><ellipse cx="77" cy="45" rx="20" ry="11" fill="#f6daad" stroke="#502926" stroke-width="2"/><ellipse cx="77" cy="44" rx="17" ry="8" fill="${sauce.color}"/><path d="m66 43 5-3m4 1 3-1m9 5-4 2" stroke="${sauce.light}" stroke-width="3" stroke-linecap="round"/></g>` : ''}
    </svg>
    ${g ? `<div class="dp-serving" style="color:${sauces[g.sauce].color}">${g.size}只${g.sauce}</div>${spice(g.sauce)}` : ''}
  </div>`
}

function message(s: State) {
  const last = s.last
  if (last.kind === 'start') return '先选客人，锅没满也能煮'
  if (last.kind === 'reset') return `${last.count}人已回原位，柴火没少`
  if (last.kind === 'cook') {
    const stars = Number(last.full) + Number(last.match)
    return `招呼了${last.guests.length}人 · 用掉1捆柴 · +${stars}${star()}`
  }
  const g = last.guest
  return `${names[g.bench]}凳 · ${g.size}只${sauces[g.sauce].name}入锅<span>本锅 +${Number(s.load===6)+Number(s.match)}${star()}</span>`
}

export function stove(s: State) {
  const served = s.last.kind === 'cook' ? s.last.guests : []
  return `<div class="dp-awards"><div class="${s.load===6?'dp-on':''}">满6只 +1${star()}</div><div class="${s.match?'dp-on':''}">2人起全同味 +1${star()}</div></div>
    ${pot(s)}
    <div class="dp-note">${message(s)}</div>
    <div class="dp-counter ${s.match?'dp-match':''}">${[0,1,2].map(i=>`<div class="dp-client">${bowl(s.waiting[i])}${served[i]?bowl(served[i],true):''}</div>`).join('')}</div>`
}
