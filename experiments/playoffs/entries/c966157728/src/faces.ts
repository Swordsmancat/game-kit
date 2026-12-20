import type { Mask } from './core/game'

// Cut-paper faces share a centre and a roughly 100-unit silhouette, from the bills to the actors.
const ink = '#27172f'
const ivory = '#fff0ca'

function mirror(detail: string): string {
  return `${detail}<g transform="scale(-1 1)">${detail}</g>`
}

function wolf(dark: boolean): string {
  const fur = dark ? '#382947' : '#628eaf'
  const side = dark ? '#241d39' : '#324d72'
  const pale = dark ? '#916083' : ivory
  return `
  <path fill="${fur}" d="M-38-8L-44-48Q-28-43-17-29Q0-35 17-29Q28-43 44-48L38-8L51 7L31 10L39 22L19 21L0 45L-19 21L-39 22L-31 10L-51 7Z"/>
  ${mirror(`
    <path fill="${side}" stroke="none" d="M-41-43L-35-10L-47 4L-23 5L-34 19L-17 17L-6 32L-8-6L-22-20Z"/>
    <path fill="${dark ? '#995c80' : '#f49291'}" stroke="none" d="M-38-39L-33-17L-24-24Z"/>
    <path stroke="none" fill="${pale}" d="M-34 6Q-16 6-7 9L0 3V40L-17 16L-26 16L-20 12Z"/>
    <path fill="#ffe689" d="M-32-12Q-20-11-6-3Q-24 11-32-12Z"/>
    <path fill="${ink}" stroke="none" d="M-21-9L-16-7L-17-1L-20-2Z"/>
    <path stroke="${dark ? '#b67a95' : '#b0e8dd'}" fill="none" stroke-width="2.8" d="M-30-17Q-19-17-9-10"/>`)}
  <path fill="${dark ? '#bd849a' : '#a0dacf'}" stroke="none" d="M0-26L5-18L0-7L-5-18Z"/>
  <path fill="#301d38" d="M-8 14Q0 11 8 14L0 22Z"/>
  <path stroke-width="2.5" fill="none" d="M0 21V25M-6 27L0 25L6 27"/>`
}

function lamb(dark: boolean): string {
  const fleece = dark ? '#483353' : '#fff9df'
  const hide = dark ? '#30213d' : '#ffcb9a'
  const curl = dark ? '#9c6180' : '#d88156'
  return `
  ${mirror(`
    <path fill="${hide}" d="M-20-8Q-39-15-51-6Q-45 15-23 6Z"/>
    <path fill="${curl}" stroke="none" d="M-30-4Q-39-6-45-4Q-40 5-29 4Z"/>
    <path fill="${curl}" d="M-21-7Q-45-1-45-19C-46-39-22-39-21-24L-27-12Z"/>
    <path fill="none" stroke="${dark ? '#512b4c' : '#ffdf85'}" stroke-width="3" d="M-29-13C-41-11-43-28-34-27Q-28-26-34-21"/>`)}
  <path fill="${hide}" d="M-28-9Q-31 34 0 41Q30 34 28-9L0-31Z"/>
  <path fill="${dark ? '#805177' : '#fff2c4'}" stroke="none" d="M-17 24Q0 7 17 24Q14 34 0 38Q-14 34-17 24"/>
  ${mirror(`
    <ellipse cx="-13" cy="5" rx="4.4" ry="7.2" fill="${dark ? '#ffe695' : ink}" stroke="none"/>
    <circle cx="-14" cy="2" r="1.6" fill="white" stroke="none"/>
    <path stroke="${dark ? '#ac718f' : '#ef897d'}" stroke-width="4" d="M-21 15L-16 14"/>
    <path fill="none" stroke-width="2.4" d="M0 20Q-2 26-7 23"/>`)}
  <path d="M-4 16H4L0 20Z" fill="${ink}"/>
  <path fill="${fleece}" d="M-21-6Q-38 0-34-18Q-36-29-24-29Q-23-41-12-38Q0-51 12-38Q23-41 24-29Q36-29 34-18Q38 0 21-6Q15 1 7-5Q-3 3-12-6Q-17-3-21-6Z"/>
  <path fill="none" stroke-width="3.6" stroke="${dark ? '#976484' : '#edb97a'}" d="M6-27C-3-36-13-18-2-15Q8-14 4-22L0-21M-23-18Q-22-24-16-24M21-22Q23-20 22-16"/>`
}

function owl(dark: boolean): string {
  const plumage = dark ? '#372642' : '#e56f50'
  const cheek = dark ? '#774966' : '#ffbb58'
  const eyes = dark ? '#ffdb7b' : '#fff7be'
  return `
  <path fill="${plumage}" d="M-37-9L-45-43Q-24-40-15-29Q0-33 15-29Q24-40 45-43L37-9Q55 28 0 43Q-55 28-37-9Z"/>
  <path fill="${cheek}" stroke="none" d="M-31 17L0 8L31 17L0 39Z"/>
  ${mirror(`
    <path d="M-37-35L-32-15L-21-23Z" stroke="none" fill="${cheek}"/>
    <path d="M-1-6C-14-34-46-14-36 9Q-30 23-13 23L0 30Z" fill="${dark ? '#281d34' : '#ffe19b'}"/>
    <circle cx="-17" cy="2" r="13.2" fill="${eyes}" stroke-width="3"/>
    <circle cx="-16" cy="2" r="7.6" fill="${ink}" stroke="none"/>
    <circle cx="-18.5" cy="-.5" r="2.5" fill="white" stroke="none"/>
    <path stroke="none" fill="${cheek}" d="M-4-9L-13-22L-3-18Z"/>`)}
  <path d="M-7 11L0 5L7 11L0 24Z" fill="#ffba46" stroke-width="3"/>
  <path d="M0-12L-4-23H4Z" fill="#ffec9f" stroke="none"/>`
}

const draw = { wolf, lamb, owl }

export const maskDefs = (['wolf', 'lamb', 'owl'] as const).map(face =>
  [false, true].map(dark => `<g id="mt-${dark ? 'shade-' : ''}${face}" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" stroke-width="4.1">${draw[face](dark)}</g>`).join('')
).join('')

export function mask(face: Mask, x: number, y: number, scale: number, dark = false): string {
  return `<use href="#mt-${dark ? 'shade-' : ''}${face}" transform="translate(${x} ${y}) scale(${scale})"/>`
}
