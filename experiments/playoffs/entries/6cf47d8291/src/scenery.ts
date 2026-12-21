const stars = Array.from({ length: 78 }, (_, i) => {
  const x = (i * 131 + i * i * 19) % 797;
  const y = 12 + (i * 71 + i * i * 3) % 235;
  return i % 9
    ? `<circle cx="${x}" cy="${y}" r="${0.55 + i % 3 * 0.28}" opacity=".${3 + i % 6}"/>`
    : `<path d="M${x} ${y - 4}l1 3 3 1-3 1-1 4-1-4-3-1 3-1z"/>`;
}).join('');

function pagoda(x: number, y: number, scale: number, floors: number) {
  let tiers = '';
  for (let i = 0; i < floors; i++) {
    const top = i === floors - 1;
    tiers += `<g transform="translate(0 ${-i * 33}) scale(${1 - 0.1 * i} 1)">
      <path fill="#211c40" d="M-34 0v-30h68V0z"/>
      <path fill="url(#jly-window)" d="M-29-4v-21h58V-4z"/>
      <path fill="none" stroke="#4b2b45" stroke-width="2" d="M-30-12h60m-54-13v22m6 0v-22m6 0v22m6 0v-22m6 0v22m6 0v-22m6 0v22m6 0v-22m6 0v22"/>
      <path fill="#231d41" d="M-56-38Q-37-23-14-45L0 ${top ? -74 : -44} 14-45Q37-23 56-38L30-19H-30Z"/>
      <path d="M-56-38Q-42-22-20-28H20Q42-22 56-38Q39-20 21-23H-21Q-39-20-56-38" fill="#75405a"/>
      <path d="M-57-41q4 12 24 12m90-12q-4 12-24 12" stroke="#ffae61" stroke-width="2" fill="none"/>
      <path d="M-40-25v20m80-20v20" stroke="#fb7551"/>
      <g fill="#ff874b"><ellipse cx="-40" cy="-15" rx="3" ry="6"/><ellipse cx="40" cy="-15" rx="3" ry="6"/></g>
    </g>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${scale})">${tiers}</g>`;
}

const city = Array.from({ length: 21 }, (_, i) => pagoda(i * 41, 330, 0.38 + ((i * 7) % 5) / 25, i % 6 === 2 ? 2 : 1)).join('');
const reflections = [32, 68, 133, 192, 298, 512, 613, 702, 760, 787].map((x, j) => {
  const lines = Array.from({ length: 14 }, (_, i) => {
    const width = 6 + (j * 13 + i * 17) % 33;
    const drift = (i * 13 + i * i * 7 + j) % 15;
    return `M${drift - width / 2} ${i * 6 + i * i / 5}h${width}l-6 2h-${width}`;
  }).join('');
  return `<path transform="translate(${x} 332)" opacity=".${j % 2 ? 4 : 7}" fill="url(#jly-ripple)" d="${lines}"/>`;
}).join('');
const water = Array.from({ length: 84 }, (_, i) => {
  const x = (i * 167 + i * i * 17) % 850 - 52;
  return `M${x} ${333 + i * 29 % 184}q${9 + i % 9} -3 ${23 + i % 49} 0`;
}).join('');

export const scenery = `<defs>
  <linearGradient id="jly-sky" x2="0" y2="1">
    <stop stop-color="#100f2b"/><stop offset=".47" stop-color="#262253"/><stop offset=".76" stop-color="#584680"/><stop offset="1" stop-color="#f79769"/>
  </linearGradient>
  <linearGradient id="jly-water" x2="0" y2="1">
    <stop stop-color="#5f5181"/><stop offset=".21" stop-color="#363369"/><stop offset=".6" stop-color="#17193d"/><stop offset="1" stop-color="#100e29"/>
  </linearGradient>
  <radialGradient id="jly-glow"><stop stop-color="#ffce5c" stop-opacity=".93"/><stop offset=".34" stop-color="#ff7133" stop-opacity=".54"/><stop offset="1" stop-color="#fc3721" stop-opacity="0"/></radialGradient>
  <radialGradient id="jly-haze"><stop stop-color="#ffa374" stop-opacity=".5"/><stop offset="1" stop-color="#ff9761" stop-opacity="0"/></radialGradient>
  <linearGradient id="jly-window" x2="0" y2="1"><stop stop-color="#be4747"/><stop offset="1" stop-color="#ffc25f"/></linearGradient>
  <linearGradient id="jly-ripple" x2="0" y2="1"><stop stop-color="#ffb45d"/><stop offset=".64" stop-color="#f46a50"/><stop offset="1" stop-color="#ee576f" stop-opacity="0"/></linearGradient>
  <g id="jly-sky-lamp"><ellipse rx="18" ry="21" fill="url(#jly-glow)"/><path fill="url(#jly-window)" d="M-5-8Q0-11 5-8L3 4H-3Z"/><ellipse cy="4" rx="3" ry="1.4" fill="#fff2c9"/></g>
  <path id="jly-wisp" d="M-40 0h85c22-2 12-14 4-9s4 9 8 2c5-13-17-20-25-8-4-4-16-5-21 4C-6-9-14-7-40 0ZM0 6h95l-32-3z"/>
</defs>
<path fill="url(#jly-sky)" d="M0 0h800v332H0z"/>
<g fill="#fff0cf">${stars}</g>
<circle cx="135" cy="251" r="110" fill="url(#jly-haze)"/>
<circle cx="135" cy="251" r="25" fill="#ffdf9e"/>
<path fill="#f1aa85" opacity=".55" d="M111 259q23 6 45-12l6 19-45 9z"/>
<g fill="#9584ba" opacity=".39"><use href="#jly-wisp" transform="translate(49 263)"/><use href="#jly-wisp" transform="translate(660 220) scale(-1.35 1.1)"/><use href="#jly-wisp" transform="translate(339 252) scale(.73)"/></g>
<g class="jly-drift"><use href="#jly-sky-lamp" transform="translate(44 122) rotate(-9)"/><use href="#jly-sky-lamp" transform="translate(252 243) scale(.6)"/><use href="#jly-sky-lamp" transform="translate(543 223) scale(.85) rotate(7)"/><use href="#jly-sky-lamp" transform="translate(759 177) rotate(16)"/><use href="#jly-sky-lamp" transform="translate(606 58) scale(.66)"/><use href="#jly-sky-lamp" transform="translate(177 64) scale(.7)"/></g>
<path fill="#544374" d="M0 230l43 14 24 25 18-4 62 23 24-10 20 4 62-18 52 18 42-5 32 12 66-23 44 3 38-21 33 12 40-4 39-18 24 15 32-8 59 27 61-44v109H0z"/>
<path fill="#383262" d="M0 281l70-6 70 26 31-3 63-20 17 10 47 1 88 24 77-25 62-3 18-7 62 13 92-28 49-2 54-37v109H0z"/>
<g opacity=".78">${city}</g>
${pagoda(15, 332, 0.88, 3)}${pagoda(76, 332, 0.6, 1)}${pagoda(766, 332, 0.86, 3)}${pagoda(721, 334, 0.52, 2)}
<path d="M0 325h800v7H0z" fill="#221c3e"/>
<path d="M0 331h800v229H0z" fill="url(#jly-water)"/>
<g class="jly-ripples">${reflections}</g>
<path d="${water}" stroke="#94b7fc" stroke-width="1.4" opacity=".25" fill="none"/>`;
