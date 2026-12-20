type Pet = 'tabby' | 'panda' | 'rabbit' | 'pup' | 'fox' | 'bear'

const coats: Record<Pet, readonly [string, string, string]> = {
  tabby: ['#ffbb57', '#cd6938', '#247677'],
  panda: ['#fff7dd', '#39323b', '#cc4936'],
  rabbit: ['#ffedd6', '#f29c83', '#668f61'],
  pup: ['#efb174', '#8a4c3b', '#bf4e3d'],
  fox: ['#f58e43', '#7d4335', '#66749a'],
  bear: ['#ac6845', '#6e3f37', '#cf8032'],
}

const lunch: readonly (readonly Pet[])[] = [
  ['tabby', 'panda', 'rabbit'], ['pup', 'fox', 'bear'],
  ['rabbit', 'tabby', 'pup'], ['bear', 'panda', 'fox'],
]

function ear(pet: Pet, fur: string, dark: string) {
  switch (pet) {
    case 'tabby':
    case 'fox':
      return `<path d="M-54-3Q-62-34-52-49Q-48-56-17-32L-23-21Z" fill="${fur}"/>
        <path d="M-48-14L-49-40Q-41-36-30-25Z" fill="#ee8b72" stroke="none"/>`
    case 'rabbit':
      return `<path d="M-36-15Q-77-55-52-61Q-34-70-13-26Z" fill="${fur}"/>
        <path d="M-39-29Q-58-53-49-54Q-42-55-26-31Z" fill="#f7a991" stroke="none"/>`
    case 'pup':
      return `<path d="M-18-27Q-62-49-70-10Q-79 23-60 25Q-44 28-38 5Z" fill="${dark}"/>`
    default:
      return `<circle cx="-43" cy="-25" r="21" fill="${pet === 'panda' ? dark : fur}"/><circle cx="-44" cy="-26" r="11" stroke="none" fill="${pet === 'panda' ? '#60444a' : dark}"/>`
  }
}

function cheek(pet: Pet, dark: string) {
  if (pet === 'panda') return `<ellipse cx="-25" cy="0" rx="17" ry="21" transform="rotate(35 -25 0)" fill="${dark}"/>`
  if (pet === 'pup') return `<path d="M-10-35Q-9 16-51 13Q-60-24-10-35Z" fill="${dark}"/>`
  if (pet === 'tabby') return `<path d="M-35-29Q-23-7-22-33M-55-5Q-31 1-52-15M-55 5Q-28 11-51 15" fill="${dark}"/>`
  if (pet === 'fox') return `<path d="M-55 2Q-19 9 0 23V36Q-46 38-55 2" fill="#fff4cc"/>`
  return ''
}

export function customer(table: number, seat: number, left: number, hurry: boolean) {
  const pet = lunch[table - 1]![seat]!
  const [fur, dark, apron] = coats[pet]
  const oneEar = ear(pet, fur, dark)
  const patch = cheek(pet, dark)
  const happy = left === -1
  const worried = hurry && !happy
  const eye = happy ? `<path d="M-33 2q7-14 15 0" fill="none" stroke="#271b26" stroke-width="5"/>`
    : `<ellipse cx="-24" cy="-1" rx="6.3" ry="8.6" fill="#271b26"/><circle cx="-26" cy="-4" r="2.6" fill="white"/>
      ${worried ? '<path d="M-31-14l12-5" stroke="#382126" stroke-width="3"/>' : ''}`
  const mirrored = `<g transform="scale(-1 1)">${patch}</g>`
  const whiskers = pet === 'tabby' || pet === 'fox'
    ? '<path d="M-46 8L-65 4M-46 14l-17 5M46 8L65 4M46 14l17 5" fill="none" stroke-width="2.5"/>' : ''
  const lost = left === -2
  return `<svg class="dpCustomer${lost ? ' dpGone' : ''}" viewBox="-100 -67 200 150" aria-hidden="true" stroke="#45252a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="0" cy="78" rx="93" ry="5" fill="#61252d" stroke="none" opacity=".4"/>
    <path d="M-72 69Q-67 27-30 25H30Q67 27 72 69Z" fill="${apron}"/>
    <path d="M-32 38L-13 65M32 38L13 65" stroke="#ffe1a5" stroke-width="9"/>
    <g class="dpHead" style="animation-delay:-${seat * 1.4}s">
      ${oneEar}<g transform="scale(-1 1)">${oneEar}</g>
      <path d="M-56 2C-55-29-33-38 0-38C36-38 52-29 56-1C65 30 31 41 1 40C-32 42-65 31-56 2Z" fill="${fur}"/>
      <path d="M-51 16Q-20 42 21 28Q44 24 53 10Q50 36 0 38Q-40 39-51 16Z" fill="#8d4836" opacity=".16" stroke="none"/>
      <g stroke="none">${patch}${mirrored}
        ${pet === 'tabby' ? `<path d="M-7-36Q0-6 7-36" fill="${dark}"/>` : ''}
        <ellipse cx="0" cy="13" rx="21" ry="15" fill="#fff5d5"/>
        <ellipse cx="-37" cy="12" rx="10" ry="5.5" fill="#f0806a" opacity=".85"/><ellipse cx="37" cy="12" rx="10" ry="5.5" fill="#f0806a" opacity=".85"/>
        <g class="dpEyes" style="animation-delay:-${seat + table * .72}s">${eye}<g transform="scale(-1 1)">${eye}</g></g>
        <path d="M-6 6Q-6 1 0 2Q7 2 6 6Q0 14-6 6" fill="#4c292d"/>
      </g>
      ${happy ? '<path d="M-11 14Q0 18 11 14Q7 34-6 25Z" fill="#ef7362" stroke-width="2.8"/>' : worried ? '<ellipse cy="18" rx="4" ry="5" fill="#903f3d" stroke-width="2.5"/>' : '<path d="M0 9V14Q-7 21-11 14M0 14Q6 21 11 14" stroke-width="2.7" fill="none"/>'}
      ${whiskers}
      ${worried ? '<path d="M45-38Q31-22 43-19Q58-19 45-38Z" fill="#83e0db" stroke-width="2.5"/>' : ''}
      ${happy ? '<path d="M-61-46l2 9 9 3-9 3-2 10-3-10-10-3 10-3ZM63-22l2 7 7 2-7 3-2 6-2-6-7-3 7-2Z" fill="#ffe478" stroke-width="2"/>' : ''}
    </g>
  </svg>`
}

export const foodShapes = `<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
  <g id="dp-jiao" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-40 7Q-34-14-25-14Q-22-23-14-19Q-9-27-1-21Q8-26 13-19Q22-22 26-14Q34-14 40 6Q42 11 33 16Q-1 32-35 16Q-43 14-40 7Z" stroke="#804331" fill="#ffd38b" stroke-width="3"/>
    <path d="M-38 7Q-26-12-8-13Q25-15 37 6Q20 19-10 17Q-32 14-38 7Z" fill="#fff2be"/>
    <path d="M-37 7Q-25-10-5-11Q17-14 32 0Q10-6-15 0Q-28 3-37 7Z" fill="#fffbe4"/>
    <path d="M-25-14Q-21-10-21-4M-14-19Q-8-13-9-7M-1-21Q5-16 3-9M13-19Q18-14 16-7M26-14L28-5M-33 8Q-18 19 12 15" fill="none" stroke="#bd7743" stroke-width="2.5"/>
    <path d="M-11 2Q1-3 11 0" stroke="#fff" stroke-width="4" fill="none"/>
  </g>
  <g id="dp-helping">
    <ellipse cy="15" rx="69" ry="16" fill="#311e26" opacity=".28"/>
    <use href="#dp-jiao" transform="translate(1 -11) scale(.8) rotate(-2)"/>
    <use href="#dp-jiao" transform="translate(-30 5) scale(.89) rotate(9)"/>
    <use href="#dp-jiao" transform="translate(29 7) scale(.91) rotate(-12)"/>
  </g>
  <g id="dp-meal">
    <ellipse cy="29" rx="55" ry="8" fill="#2f1a29" opacity=".25"/>
    <ellipse rx="67" ry="15" fill="#954933" stroke="#422329" stroke-width="4"/>
    <use href="#dp-helping" transform="translate(0 -10) scale(.88)"/>
    <path d="M-65 1Q0 21 65 1Q56 34 0 35Q-53 35-65 1Z" fill="#fff1c8" stroke="#39232c" stroke-width="3.5"/>
    <path d="M-58 11Q0 29 58 11" stroke="#408484" stroke-width="5" fill="none"/>
    <path d="M-46 21Q-24 30-5 30" stroke="#e6b779" stroke-width="4" fill="none"/>
  </g>
  <g id="dp-vapour" stroke="#fffce4" fill="none" stroke-width="5" stroke-linecap="round">
    <path d="M-22 4Q-32-5-24-14T-24-32M0 0Q-11-9 0-23T0-42M23 4Q14-5 23-14T23-29"/>
  </g>
</defs></svg>`
