import { jewels } from './jewels'

const surface = Array.from({ length: 34 }, (_, i) => {
  const x = (i * 151) % 845 - 48
  const y = 81 + (i * 19) % 25
  const width = 20 + (i * 23) % 95
  return `<path d="M${x} ${y}q${width / 2} -6 ${width} -2q-${width / 2} -1 -${width} 2"/>`
}).join('')

const shoal = [[77, 213, .82], [122, 224, .56], [151, 206, .79], [185, 217, .42], [203, 198, .5],
  [454, 251, -.62], [499, 237, -1], [523, 260, -.45], [555, 253, -.6], [568, 229, -.5]] as const
const dust = Array.from({ length: 78 }, (_, i) => {
  const x = (i * 129) % 800
  const y = 95 + (i * 79) % 335
  return `<circle cx="${x}" cy="${y}" r="${.5 + (i % 4) * .31}" opacity="${.19 + (i % 6) * .09}"/>`
}).join('')
const bubbles = Array.from({ length: 24 }, (_, i) => {
  const x = 8 + ((i * 75 + (i % 4) * 21) % 791)
  const y = 140 + (i * 125) % 266
  return `<use href="#u75-air" transform="translate(${x} ${y}) scale(${.3 + (i % 7) * .12})"/>`
}).join('')
const weeds = [[8, 386, .87], [65, 407, -.68], [134, 391, .42], [215, 411, -.64],
  [322, 399, .45], [511, 399, -.43], [638, 392, .68], [742, 423, .84], [793, 378, -1.12]] as const
const sprig = 'M0 3Q-7-16-1-28T-6-68M-1-27Q-21-27-24-39L-23-48M-16-31Q-35-33-37-46M-3-19Q7-22 12-35L10-52M12-36Q24-41 25-48M-1-40Q-13-42-15-57L-13-63M-2-49Q4-50 3-63'
const coastline = 'M0 374Q42 361 94 372T211 378Q259 385 318 375T442 377Q521 391 665 367T800 363V448H0Z'

export const sea = `<svg aria-hidden="true" width="800" height="560" class="u75-layer" viewBox="0 0 800 560">
<defs>
${jewels}
<linearGradient id="u75-water" x2="0" y2="1">
  <stop stop-color="#72f3dc"/><stop offset=".22" stop-color="#128dad"/><stop offset=".5" stop-color="#05607d"/><stop offset=".78" stop-color="#07344a"/><stop offset="1" stop-color="#082437"/>
</linearGradient>
<linearGradient id="u75-sun" x2="0" y2="1"><stop stop-color="#ffffc3" stop-opacity=".6"/><stop offset="1" stop-color="#92ffe7" stop-opacity="0"/></linearGradient>
<linearGradient id="u75-edge"><stop stop-color="#063242" stop-opacity=".66"/><stop offset=".42" stop-color="#157685" stop-opacity="0"/><stop offset="1" stop-color="#042633" stop-opacity=".8"/></linearGradient>
<linearGradient id="u75-sand" x2=".07" y2="1"><stop stop-color="#2c9a9b"/><stop offset=".35" stop-color="#176375"/><stop offset="1" stop-color="#082d3c"/></linearGradient>
<linearGradient id="u75-night" x2=".07" y2="1"><stop stop-color="#103e50"/><stop offset="1" stop-color="#062435"/></linearGradient>
<linearGradient id="u75-weed" x2="0" y2="1"><stop stop-color="#81f6c5"/><stop offset=".45" stop-color="#20bcaa"/><stop offset="1" stop-color="#095069"/></linearGradient>
<g id="u75-air">
  <circle r="6" fill="#44d4e6" fill-opacity=".13" stroke="#6fddd9" stroke-width=".9"/>
  <path d="M-4 -1Q-3-4 0-4" stroke="#eeffff" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  <circle cx="2" cy="3.5" r=".92" fill="#acf6ff"/>
</g>
<path id="u75-fish" d="M-10 0Q-7-4-2-4L4-7L2-4L10-1L16-6L14 0L16 5L10 1L0 4L1 6L-4 4Q-7 3-10 0Z"/>
<path id="u75-reed" d="M0 5C-34-34 2-47-16-88C16-58-12-49 0-22C3-55 35-59 26-95C51-53 10-28 9-9Q19-43 42-39Q22-21 17 0Z"/>
<g id="u75-coral" stroke-linecap="round" fill="none">
  <path d="${sprig}" stroke="#893e78" stroke-width="7" transform="translate(1 2)"/>
  <path d="${sprig}" stroke="url(#u75-red)" stroke-width="5"/>
</g>
</defs>
<rect width="800" height="560" fill="url(#u75-water)"/>
<g fill="url(#u75-sun)" opacity=".73">
  <path d="M210 70L-80 379H82L255 70Z M266 70L74 418H101L277 70Z M306 70L196 385H290L353 70Z"/>
  <path d="M365 70L323 375H341L373 70Z M390 70L456 441H585L450 70Z M465 70L660 400H710L485 70Z" opacity=".63"/>
</g>
<ellipse cx="295" cy="58" rx="385" ry="98" fill="url(#u75-halo)" opacity=".75"/>
<g fill="#dffff4" opacity=".56">${surface}</g>
<g fill="#09485e" opacity=".62">
  ${shoal.map(([x, y, size]) => `<use href="#u75-fish" transform="translate(${x} ${y}) scale(${size} ${Math.abs(size)})"/>`).join('')}
</g>
<g fill="#075369" opacity=".72">
  <path d="M0 165L52 203L64 245L83 248L106 301L163 320L208 364L233 336L270 329L297 349L366 372L418 335L451 341L480 310L520 297L534 317L591 313L657 258L691 242L721 224L739 173L800 151V423H0Z"/>
  ${weeds.map(([x, y, size]) => `<use href="#u75-reed" transform="translate(${x} ${y - 36}) scale(${-size * 1.45} ${Math.abs(size) * 1.6})"/>`).join('')}
</g>
<rect width="800" height="440" fill="url(#u75-edge)"/>
<g fill="#d8fff6">${dust}</g>
<g opacity=".82">${bubbles}</g>
<path d="${coastline}" fill="url(#u75-sand)" stroke="#43999b" stroke-width="2"/>
<g fill="none" stroke-linecap="round">
  <path d="M35 381Q90 375 122 383T221 386M253 399Q295 382 356 385M391 390Q424 393 474 391M562 385Q623 368 687 375" stroke="#6bcabd" stroke-width="3" opacity=".28"/>
  <path d="M30 393Q83 385 130 394M567 394Q630 381 736 385" stroke="#bfffe2" stroke-dasharray="1 14" stroke-width="3" opacity=".42"/>
</g>
<g fill="url(#u75-weed)">
  ${weeds.map(([x, y, size]) => `<use href="#u75-reed" transform="translate(${x} ${y}) scale(${size} ${Math.abs(size)})"/>`).join('')}
</g>
<use href="#u75-coral" transform="translate(24 404) rotate(-12) scale(1.4)"/>
<use href="#u75-coral" transform="translate(715 406) rotate(8) scale(.9)"/>
<use href="#u75-coral" transform="translate(786 391) rotate(15) scale(-1.32 1.32)"/>
<path d="M0 378Q33 374 69 400Q101 389 129 417Q171 409 214 441L560 455Q636 401 679 410Q697 390 741 404Q762 378 800 371V455H0Z" fill="#073043"/>
<path d="M0 0H800V74Q400 91 0 74Z" fill="url(#u75-night)" stroke="#d8b567" stroke-width="2.2"/>
<path d="M0 70Q400 86 800 70" fill="none" stroke="#5de2cc" stroke-opacity=".4"/>
<path d="M0 443Q200 434 400 441T800 438V560H0Z" fill="url(#u75-night)" stroke="#c9a769" stroke-width="2"/>
<path d="M0 448Q200 439 400 446T800 443" fill="none" stroke="#51ccbe" stroke-opacity=".42"/>
</svg>`
