export const colors = ['#ffac67', '#80e6f5'] as const

const dust = Array.from({ length: 102 }, (_, i) => {
  const x = (i * 353 + i * i * 23 + 29) % 799
  const y = 72 + (i * 179 + i * i * 41) % 389
  const r = i % 8 === 0 ? 1.8 : i % 3 === 0 ? 1.2 : 0.85
  return `<circle cx="${x}" cy="${y}" r="${r}" opacity="${0.25 + (i % 7) * 0.085}"/>`
}).join('')

export const atlas = `<defs>
  <linearGradient id="cd277-space" x1="0" x2=".82" y1="0" y2="1">
    <stop stop-color="#121732"/><stop offset=".45" stop-color="#202956"/>
    <stop offset=".78" stop-color="#1c264b"/><stop offset="1" stop-color="#10172e"/>
  </linearGradient>
  <radialGradient id="cd277-iris">
    <stop stop-color="#7162ac" stop-opacity=".5"/><stop offset="1" stop-color="#463d91" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="cd277-shine">
    <stop stop-color="#d8b9ff" stop-opacity=".6"/><stop offset="1" stop-color="#9261ff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="cd277-planet" x2=".55" y2=".9">
    <stop stop-color="#9379bc"/><stop offset=".38" stop-color="#625293"/><stop offset="1" stop-color="#292f63"/>
  </linearGradient>
  <linearGradient id="cd277-flame">
    <stop stop-color="#ff6b53" stop-opacity=".06"/><stop offset=".65" stop-color="#ffb671"/><stop offset="1" stop-color="#fff4c6"/>
  </linearGradient>
  <path id="cd277-glint" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
  <g id="cd277-pebble">
    <path d="M-13-5-5-11 7-9 13-1 10 8 1 12-9 7Z" fill="#384675"/>
    <path d="M-13-5-5-11 7-9 3-4-4 2-11 2Z" fill="#6773a4"/>
    <path d="M-11 2-4 2 3-4 1 6-2 9-9 7Z" fill="#4a5889"/>
  </g>
  <g id="cd277-planetary">
    <ellipse rx="94" ry="15" fill="none" stroke="#7364a7" stroke-width="7"/>
    <circle r="44" fill="url(#cd277-planet)"/>
    <path d="M-43-9Q-12-3 43-8L44 0Q-4 6-44-3ZM-41-16Q-4-11 42-14Q-2-15-39-21Z" fill="#9384c1" opacity=".54"/>
    <path d="M-22-38A44 44 0 1 0 36-25Q54 7 20 19T-22-38" fill="#242c61" opacity=".53"/>
    <path d="M-94 0C-94 19 94 19 94 0" stroke="#a390c3" stroke-width="6" fill="none"/>
    <path d="M-105 0C-105 27 105 27 105 0" stroke="#7b7db5" stroke-width="1.4" fill="none"/>
  </g>
  <g id="cd277-stone" stroke-linejoin="round">
    <path d="M-29-8-17-25 2-31 18-25 29-10 31 7 17 26-3 31-22 21-31 4Z" fill="#171938" stroke="#171938" stroke-width="5"/>
    <path d="M-29-8-17-25 2-31 18-25 29-10 31 7 17 26-3 31-22 21-31 4Z" fill="#7650ba" stroke="#d5b7ff" stroke-width="2"/>
    <path d="M-29-8-17-25 2-30 18-24 23-12 8 7-12 12-28 3Z" fill="#b790fc"/>
    <path d="M-26-12-15-25 2-30 14-24-4-20-21-6Z" fill="#ecd5ff"/>
    <path d="M1-28 17-23 22-12 11-5 7-14Z" fill="#cbabff"/>
    <path d="M-29 4-12 12-4 29-21 20ZM23-12 29-7 30 6 13 21 9 7Z" fill="#865bcc"/>
    <path d="M-12 12 2 19 12 15 23 15 16 25-3 30Z" fill="#553393"/>
    <g transform="rotate(-27) translate(-8 -10)">
      <ellipse rx="9.5" ry="7.4" cy="1.8" fill="#e4caff"/>
      <ellipse rx="9.5" ry="7.4" fill="#613da4"/><ellipse rx="7.2" ry="4.6" cy="2" fill="#885bce"/>
    </g>
    <ellipse cx="11" cy="10" rx="6" ry="5.5" fill="#d0a8ff"/><ellipse cx="11" cy="9" rx="6" ry="5.5" fill="#52348d"/>
    <circle cx="12" cy="-13" r="3.7" fill="#9161d9"/><circle cx="-14" cy="12" r="2.6" fill="#6741aa"/>
    <path d="M-23 5-13 9-9 8M14-21 18-17" fill="none" stroke="#f3deff" stroke-width="2.3" stroke-linecap="round"/>
  </g>
  <g id="cd277-boulder">
    <path d="M-47-27-25-43 5-48 36-34 50-9 47 20 20 43-8 47-40 31-51 3Z" fill="#354269" stroke="#0a122c" stroke-width="4"/>
    <path d="M-46-27-25-42 4-46 34-33 40-19 16-9-15-3-46-14Z" fill="#8095b7"/>
    <path d="M-46-27-25-42 5-46 24-37-15-35-41-20Z" fill="#b7c6d6"/>
    <path d="M-15-3 17-9 40-19 49-9 44 17 20 27-4 20Z" fill="#55688f"/>
    <path d="M-45-14-15-3-4 20-26 32-39 24-50 3Z" fill="#455682"/>
    <path d="M-14 43 9 31 23 30 36 27 18 41-8 45Z" fill="#222c52"/>
    <ellipse cx="17" cy="-28" rx="8" ry="4.8" fill="#5d709a"/><ellipse cx="-21" cy="-32" rx="5.5" ry="3.6" fill="#6a7fa4"/>
    <path d="M-21 21-15 16-8 19-8 26-15 29-22 26Z" fill="#2b385e"/>
    <circle cx="29" cy="17" r="5.8" fill="#334169"/><circle cx="33" cy="6" r="3.6" fill="#40527a"/>
  </g>
</defs>`

export function cosmos(stage: number): string {
  const planet = ['translate(593 151) rotate(-21)', 'translate(412 383) rotate(24)', 'translate(147 145) rotate(-31)'][stage]
  return `<rect width="800" height="560" fill="url(#cd277-space)"/>
    <ellipse cx="416" cy="264" rx="383" ry="235" fill="url(#cd277-iris)"/>
    <g fill="none" stroke-linecap="round">
      <path d="M-55 426Q240 343 421 212T837 60" stroke="#555599" stroke-width="83" opacity=".15"/>
      <path d="M-55 434Q298 304 421 218T837 49" stroke="#7878cc" stroke-width="27" opacity=".08"/>
      <path d="M-44 349C198 405 355 103 860 64M-72 417C248 358 393 195 813 113" stroke="#646ca0" stroke-width="1.2" opacity=".22"/>
    </g>
    <use href="#cd277-planetary" transform="${planet}" opacity=".62"/>
    <g fill="#bcd9ff">${dust}</g>
    <g fill="#a1bde6" opacity=".9">
      <use href="#cd277-glint" x="151" y="208"/><use href="#cd277-glint" x="460" y="350"/>
      <use href="#cd277-glint" x="333" y="113"/><use href="#cd277-glint" x="660" y="392"/>
      <use href="#cd277-glint" x="568" y="236"/><use href="#cd277-glint" x="89" y="397"/>
    </g>
    <g opacity=".85"><use href="#cd277-pebble" transform="translate(59 441) rotate(20) scale(1.25)"/>
      <use href="#cd277-pebble" transform="translate(103 423) rotate(-30) scale(.59)"/>
      <use href="#cd277-pebble" transform="translate(183 400) rotate(80) scale(.78)"/>
      <use href="#cd277-pebble" transform="translate(127 427) rotate(40) scale(.32)"/>
      <use href="#cd277-pebble" transform="translate(541 109) scale(.45)"/>
      <use href="#cd277-pebble" transform="translate(743 93) rotate(-14) scale(.69)"/>
    </g>
    <path d="M0 113 28 97 43 100 32 115 8 121 0 133ZM0 386 28 422 47 430 68 449 144 466H0ZM800 377 785 404 757 414 744 441 687 465H800Z" fill="#26365b"/>
    <path d="M0 392 27 430 65 445 98 472H0ZM800 383 778 429 752 443 737 469H800Z" fill="#152041"/>`
}
