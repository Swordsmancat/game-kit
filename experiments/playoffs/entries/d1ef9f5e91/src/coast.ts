const colors = ['#ff614c', '#ffc545', '#21b6b6', '#fa7d95', '#ffeac2'];

function bunting(x: number, y: number, slope: number) {
  const sag = (t: number) => t * slope + t * (1 - t) * 64;
  let cloth = '';
  for (let i = 0; i < 8; i++) {
    const a = i / 8, b = (i + .85) / 8;
    cloth += `<path fill="${colors[i % 5]}" d="M${a * 165} ${sag(a)}L${b * 165} ${sag(b)}l-12 21Z"/>`;
  }
  return `<g transform="translate(${x} ${y})"><path d="M0 0 Q82.5 ${32 + slope / 2} 165 ${slope}" fill="none" stroke="#33536b" stroke-width="2"/>${cloth}</g>`;
}

function tent(x: number, y: number, scale: number, color: string) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path fill="#86483a" d="M-37 0h4v56h-4zm70 0h4v56h-4zM-1-30h2v-19h-2z"/>
    <path fill="${color}" d="M0-49l18 4-18 6zM-45 0Q-13-12 0-35Q14-12 45 0v6h-90z"/>
    <path fill="#fff5cc" d="M-27 0Q-8-15 0-35L-9 0zm36 0L0-35Q8-15 27 0z"/>
    <path fill="#b94736" d="M-45 0h90v3q-9 15-18 0h-18q-9 15-18 0h-18q-9 15-18 0z"/>
    <path fill="#ffe09c" d="M-27 0h18v4a9 9 0 0 1-18 0zm36 0h18v4a9 9 0 0 1-18 0z"/>
    <rect x="-40" y="31" width="80" height="24" fill="${color}"/><path fill="#ffcc68" d="M-42 30h84v5h-84z"/>
  </g>`;
}

function crowd() {
  let figures = '';
  for (let i = 0; i < 38; i++) {
    const x = (i * 37 + 9) % 810;
    const y = 487 + (i % 3) * 9;
    const shirt = colors[(i * 3) % 5];
    figures += `<g transform="translate(${x} ${y}) scale(${.6 + (i % 4) * .13})">
      <ellipse rx="10" ry="2.4" fill="#bf7662" opacity=".46"/>
      <path d="M-3 0l1-10h4L4 0M-3-14l-7 ${i % 3 ? -7 : 5}M4-14l7 -5" fill="none" stroke="#734655" stroke-width="3" stroke-linecap="round"/>
      <path fill="${shirt}" d="M-6-8l1-8q5-4 10 0l1 8Z"/><circle cy="-21" r="5.5" fill="#343e56"/>
      ${i % 3 === 0 ? '<path fill="#ffb33b" d="M-9-22h3q6-11 12 0h3v2h-18Z"/>' : ''}</g>`;
  }
  return figures;
}

function sea() {
  let glitter = '';
  for (let i = 1; i <= 88; i++) {
    const x = i * 143 % 814 - 12;
    glitter += `<path d="M${x} ${396 + i * 29 % 56}h${i % 7 * 4 + 3}" opacity="${.25 + i % 5 * .1}"/>`;
  }
  return `<path fill="url(#kp-water)" d="M0 391h800v120H0Z"/>
    <path fill="#fff1ad" opacity=".7" d="M550 392h154l-70 4 45 4-100 2 73 3-49 6 34 4-62 2 29-5-37-4 55-9Z"/>
    <g stroke="#fff9d6" stroke-width="2" stroke-linecap="round">${glitter}</g>
    <g transform="translate(336 408)"><path fill="#fc7450" d="M-12 0h27l-6 5H-7Z"/><path fill="#fff8ce" d="M0-26L-10-3H0ZM2-19L13-3H2Z"/></g>
    <path fill="#ffdb91" stroke="#fff8d6" stroke-width="7" d="M-10 432Q73 441 144 461T351 464Q535 445 598 459T810 431V570H-10Z"/>
    <path fill="#fcb972" d="M0 455q129 6 206 31t269-1q194-2 325-32v107H0Z"/>
    <path stroke="#fff" stroke-width="2.5" fill="none" d="M54 432q20-2 44 5t41 4m20 8q40 14 76 9m155-6q37-12 82-7m33-3q74 14 105 7m95-8q32-4 64-18"/>`;
}

const sky = `<defs>
    <linearGradient id="kp-sky" x2="0" y2="1"><stop stop-color="#2889c3"/><stop offset=".48" stop-color="#62cede"/><stop offset=".87" stop-color="#bcece1"/><stop offset="1" stop-color="#ffe5b3"/></linearGradient>
    <linearGradient id="kp-water" x2="0" y2="1"><stop stop-color="#328fa9"/><stop offset=".5" stop-color="#2bb7bb"/><stop offset="1" stop-color="#a6e4c9"/></linearGradient>
    <radialGradient id="kp-aura"><stop stop-color="#ffefad" stop-opacity=".82"/><stop offset="1" stop-color="#fff1aa" stop-opacity="0"/></radialGradient>
    <linearGradient id="kp-cloud" x2="0" y2="1"><stop stop-color="#fffcdf"/><stop offset="1" stop-color="#dcfaf7"/></linearGradient>
    <g id="kp-bank"><path fill="url(#kp-cloud)" d="M0 50Q15 30 34 39C34 12 62 6 78 21C90-16 148-22 163 18Q190 9 198 35Q222 31 229 46L262 50Q152 59 0 50Z"/><path fill="#b9e9ed" d="M4 50q21-13 35-4q10-26 35-10q7-22 42-13q22-1 32 19q16-12 35 1l41 8Z"/></g>
    <path id="kp-gull" fill="#276584" d="M-13-3Q-5-5 0 0Q4-8 14-7Q6-5 1 4L-1 4Q-5-2-13-3Z"/>
  </defs>
  <path fill="url(#kp-sky)" d="M0 0h800v394H0Z"/>
  <circle cx="624" cy="117" r="210" fill="url(#kp-aura)"/>
  <circle cx="624" cy="117" r="44" fill="#fff7c2" opacity=".24"/><circle cx="624" cy="117" r="34" fill="#fffbd3"/>
  <g fill="#fffde7" opacity=".32"><path d="M0 89L245 93L80 97ZM480 132L800 116V123ZM46 337L460 347H104ZM310 193L537 180L414 193Z"/></g>
  <g opacity=".78"><use href="#kp-bank" transform="translate(-104 93) scale(1.18)"/><use href="#kp-bank" transform="translate(533 141) scale(.67)"/><use href="#kp-bank" transform="translate(678 103) scale(1.35)"/></g>
  <g opacity=".72"><use href="#kp-bank" transform="translate(-108 286) scale(1.7)"/><use href="#kp-bank" transform="translate(158 322) scale(.87)"/><use href="#kp-bank" transform="translate(455 320) scale(1)"/><use href="#kp-bank" transform="translate(653 266) scale(1.6)"/></g>
  <g opacity=".82"><use href="#kp-gull" transform="translate(364 97) scale(.8)"/><use href="#kp-gull" transform="translate(389 87) scale(.47)"/><use href="#kp-gull" transform="translate(39 204)"/><use href="#kp-gull" transform="translate(64 190) scale(.61)"/><use href="#kp-gull" transform="translate(757 213) scale(.78)"/></g>
  <path fill="#90cfc8" d="M0 317l103 41 38-6q30-5 53 12l67 9 52 19H0ZM800 301l-95 29-70 38-65-12q-29-1-56 17l-94 19h380Z"/>
  <path fill="#4b9da6" d="M0 319l41 14 32 25 58 8 17 13 55 13H0ZM800 327l-38 9-24 20-76 15-59 21h197Z"/>
  <path fill="#77b976" d="M0 312l44 16 34 25 56 8 22 20-36-10-48-4-36-19-36-5ZM800 319l-52 16-41 28 49-13 44-9Z"/>`;

export const coast = sky + sea() + tent(17, 423, 1.07, '#f05c46') + tent(76, 451, .52, '#219fba')
  + tent(718, 451, .56, '#fe7150') + tent(777, 426, 1, '#169bb4') + crowd()
  + bunting(-47, 345, 63) + bunting(680, 408, -65);

export const lighthouse = `<g transform="translate(700 274)">
  <path d="M-90 118Q-76 107-65 107L-48 90L-21 80L40 79L56 97L78 101L91 118Z" fill="#30677e"/>
  <path d="M-80 114L-56 95L-33 85L16 73L46 87L65 104L44 100L27 89L-33 93L-47 106Z" fill="#539b87"/>
  <path d="M-43 84l14-8 64-1 14 10-39 5Z" fill="#96ca62"/>
  <path d="M-11 7L-20 79H20L11 7Z" fill="#fff4c9" stroke="#204960" stroke-width="2.5"/>
  <path fill="#f34e39" d="M-12 17h24l2.5 18h-29ZM-17 54h34l2 17h-38Z"/>
  <path fill="#643549" opacity=".26" d="M5 9h6l9 70H9Z"/>
  <path fill="#174660" d="M-4 79v-8a4 4 0 0 1 8 0v8ZM-3 47v-7h6v7ZM-19 5h38l-4 7h-30Z"/>
  <g stroke="#194862" stroke-width="2.5"><path d="M-10 5v-19h20V5Z" fill="#ffcf52"/><path d="M-15-13Q-13-21 0-25Q13-21 15-13Z" fill="#f55237"/><path d="M0-24v-11M-18 5v-7h36v7" fill="none"/></g>
  <path fill="#ff7051" d="M0-35h20l-4 4 4 4H0Z"/>
  <circle cy="-6" r="34" fill="url(#kp-aura)"/><circle cy="-6" r="5.6" fill="#fffde4"/>
</g>`;
