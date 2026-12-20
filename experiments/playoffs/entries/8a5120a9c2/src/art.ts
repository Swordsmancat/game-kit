import type { State } from './core/game'

export type Guest = State['waiting'][number]
export const sauces = {
  醋: { name: '陈醋', color: '#723b35', light: '#c77946' },
  辣: { name: '红油', color: '#bd3326', light: '#ff7744' },
  蒜: { name: '蒜泥', color: '#32604c', light: '#91c991' },
}

export function spice(type: Guest['sauce']) {
  const shape = type === '醋' ? `
    <path fill="#7e3a30" d="M10 4h9v6q9 5 6 13-1 5-10 5T4 22Q2 15 10 10Z"/>
    <rect x="8.5" y="2" width="12" height="5" rx="2" fill="#c18345"/>
    <path fill="#ffce7b" d="M7 16q7 2 15 0v6q-8 3-15 0Z"/><path d="M10 11l-3 3" stroke="#ffe7a6"/>`
    : type === '辣' ? `
    <path fill="#ee4727" d="M22 7C13 2 17 20 2 24c13 3 28-9 20-17Z"/>
    <path fill="#608354" d="M16 9q1-5 6-4l4-4 2 2-4 4 1 5-5-3Z"/>
    <path d="M11 21q5-3 7-8" fill="none" stroke="#ffbc62"/>`
    : `<path fill="#ffefbd" d="M13 3q2 6-4 8-8 3-6 11t12 4q11 3 12-6 0-6-7-9-5-2-3-8Z"/>
    <path fill="none" stroke="#ac7a48" d="M14 12q-7 7-2 13m5-13q6 8 1 13"/>
    <path fill="#629856" d="M16 9Q14 1 22 1q0 6-6 8Z"/>`
  return `<svg class="dp-spice" viewBox="0 0 30 30" aria-hidden="true"><g stroke="#542d28" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${shape}</g></svg>`
}

const outfits = [
  ['#cb4936','#f68856'], ['#317979','#75b8a3'], ['#976754','#d19a63'], ['#c66078','#ffa693'],
  ['#356885','#8fc4c6'], ['#966b97','#da9db5'], ['#c4842c','#ffcb63'], ['#498265','#add080'],
  ['#b84937','#f89c6a'], ['#4c7279','#88a7b4'], ['#a5603e','#ecb55b'], ['#97506a','#f38685'],
]
const skin = ['#ffc48b','#ffd3a2','#eb9965','#ffd6a6','#ffbc81','#ffd4a4']
const hair = ['#3c2526','#40282d','#473036','#352431','#312631','#6a382f','#3e2731','#463040','#46302b','#979089','#48302b','#60332a']
const eyeTypes = [
  '<ellipse cx="37" cy="48" rx="2.7" ry="3.6"/><ellipse cx="63" cy="48" rx="2.7" ry="3.6"/>',
  '<path fill="none" d="M31 49q5-8 10 0m18 0q5-8 10 0"/>',
  '<path fill="none" d="M32 46l9 2m17 0 10-2"/>',
  '<circle cx="37" cy="48" r="3"/><circle cx="63" cy="48" r="3"/><path d="m34 47-3-2m35 2 3-2"/>',
]
const mouths = [
  '<path fill="#b34338" d="M44 54q5 2 12 0-2 11-9 5Z"/>',
  '<path fill="none" d="M45 55q5 5 10 0"/>',
  '<ellipse cx="50" cy="57" rx="2.8" ry="2.2" fill="#b34d44"/>',
]

function hairStyle(i: number, color: string, trim: string): [string, string] {
  const knot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="11" fill="${color}"/>
      <path d="M${x-6} ${y-3}q2-4 7-4" stroke="#fff1c2" opacity=".34" fill="none"/>`
  const flower = `<path d="M20 19q-4-10 5-8 5-7 9 2 10 0 4 8-1 9-9 4-7 5-9-6Z" fill="#f56949"/><circle cx="29" cy="18" r="3" fill="#ffd364"/>`
  const bun = `<path fill="${color}" d="M20 46C12 5 89 5 80 46l-6-6-4-11Q57 39 32 35l-6 10Z"/>`
  const cap = `<path fill="${trim}" d="M18 35q2-24 32-24t32 24Q50 21 18 35Z"/>
    <path fill="#553333" d="M17 39v-8q32-12 66 0v8q-32-10-66 0Z"/><circle cx="50" cy="30" r="4" fill="#ffce6f"/>`
  switch (i) {
    case 0: return [knot(24, 20) + knot(76, 20), `${bun}${flower}<path fill="${color}" d="M32 33l21-7-7 12 13-5"/>`]
    case 1: return ['', `${bun}${cap}<circle cx="50" cy="9" r="5" fill="#ec6a41"/>`]
    case 2: return [knot(48, 12), `<path fill="${color}" d="M19 43Q10 14 50 14t30 29l-8-12-9-6q-13 4-27 0L26 39Z"/>
      <path d="M30 39l10 2m20 0 10-2" stroke-width="4"/>`]
    case 3: return [knot(65, 13), `${bun}<path fill="${color}" d="M28 29q4 20 36-5l8 13-1-14Z"/>${flower}`]
    case 4: return ['', `${bun}<path d="M18 37q33-8 65 0l-2-9q-32-8-62 0Z" fill="${trim}"/><path d="m76 31 18-8-4 10 5 9-17-4Z" fill="${trim}"/>`]
    case 5: return [knot(20, 42) + knot(80, 42), `${bun}<path d="M20 36q30-29 60 0-3-22-30-22T20 36" fill="${trim}"/>`]
    case 6: return ['', cap + '<path d="M40 11l9-6 11 6" fill="#ed6445"/>']
    case 7: return [knot(51, 12), `${bun}<path d="M38 12l27 4" stroke="#ffd264"/><circle cx="68" cy="16" r="4" fill="#cc5243"/>`]
    case 8: return ['', `${bun}<path d="M23 34Q33 7 57 17L43 28l7 9-17-5Z" fill="${color}"/>`]
    case 9: return [knot(37, 14), `<path d="M20 47q-5-33 30-33t30 33Q67 41 64 26q-22 15-32 7L23 47Z" fill="${color}"/><path d="M25 31q5-10 21-12" stroke="#d5c6ac" fill="none"/>`]
    case 10: return ['', `${bun}<path fill="#e9b660" d="M8 36Q23 24 46 9q4-3 8 0l38 27q-45-6-84 0Z"/><path d="M50 11 31 32m21-20 16 20" stroke="#a96d37"/>`]
    default: return [knot(26, 19), `${bun}<path fill="#f78a65" d="M22 19 10 8q-3 11 8 14L7 28q16 7 15-9Z"/>`]
  }
}

export function portrait(g: Guest) {
  const i = g.face
  const [coat, trim] = outfits[g.coat] as [string, string]
  const face = skin[i % skin.length]!
  const [behind, fringe] = hairStyle(i, hair[i]!, trim)
  const glasses = i === 6 || i === 9 ? '<g fill="none" stroke-width="2"><circle cx="36" cy="48" r="9"/><circle cx="64" cy="48" r="9"/><path d="M45 47q5-2 10 0"/></g>' : ''
  const beard = i === 2 || i === 10 ? '<path fill="#482e2a" d="M50 54q-5-5-10 1l-7 3q8 4 17-3 10 7 18 3l-7-3q-6-6-11-1Z"/>' : ''
  return `<svg class="dp-person" aria-hidden="true" viewBox="0 0 100 105">
    <g stroke="#442429" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.7">
    <path fill="#532e31" d="M21 97q0-21 29-18t30 18q-6 8-29 2-27 6-30-2Z"/>
    <path fill="${coat}" d="M21 89Q14 70 40 62H60Q86 69 79 89L74 94Q49 99 25 94Z"/>
    <path d="M34 64 56 83l5-8-16-14Z" fill="${trim}"/>
    <path d="m58 63-23 28h8l23-25Z" fill="#ffdf9d"/>
    <path d="M25 76q7 0 14 9m36-9q-7 0-14 9" fill="none"/>
    <path d="M24 90q0-12 10-9l6 8-6 5Zm52 0q0-12-10-9l-6 8 6 5Z" fill="${trim}"/>
    <path fill="${face}" d="M34 88q2-9 10-5 6 5 1 9-8 5-11-4Zm32 0q-2-9-10-5-6 5-1 9 8 5 11-4Z"/>
    <g transform="rotate(${i%3===0?-4:i%3===2?3:0} 50 49)">
    ${behind}<path d="M26 44Q13 39 16 52q3 7 12 3m46-11q12-5 10 8-2 7-12 3" fill="${face}"/>
    <path fill="${face}" d="M22 41Q23 17 50 17t28 24q6 27-28 27T22 41Z"/>
    <path d="M26 55q24 17 48 0Q70 66 50 66T26 55Z" fill="#ca573a" opacity=".23" stroke="none"/>
    <g fill="#eb6550" stroke="none" opacity=".68"><ellipse cx="31" cy="54" rx="6" ry="3"/><ellipse cx="69" cy="54" rx="6" ry="3"/></g>
    ${fringe}<g fill="#45252b" stroke-width="1.9">${eyeTypes[i%4]}${mouths[i%3]}${glasses}${beard}</g>
    </g></g></svg>`
}

export function pointer() {
  return `<svg class="dp-pointer" viewBox="0 0 50 56" aria-hidden="true">
    <g stroke="#622f24" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8">
    <path d="M13 11 8 5M8 19H2M22 8l1-6" stroke="#ffdf69"/>
    <path fill="#fff4d4" d="M19 34 13 18q-1-7 6-5l8 13q-1-7 6-5 4-6 9 0 6-2 6 5l-1 15-17 8q-15-8-20-16 2-7 9 1Z"/>
    <path fill="#f36c45" d="M25 46 45 37l4 9-19 9Z"/></g></svg>`
}
