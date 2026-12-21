// Reusable painted elements share the same 800 × 560 coordinate system.
export function repeat(count: number, draw: (i: number) => string): string {
  let svg = '';
  for (let i = 0; i < count; i++) svg += draw(i);
  return svg;
}

export const use = (name: string, x: number, y: number, scale = 1) =>
  `<use href="#wc-${name}" transform="translate(${x} ${y}) scale(${scale})"/>`;

function wash(id: string, ...colors: string[]): string {
  return `<linearGradient id="wc-${id}" x2="0" y2="1">${colors.map((color, i) =>
    `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
}

function halo(id: string, color: string): string {
  return `<radialGradient id="wc-${id}"><stop stop-color="${color}" stop-opacity=".85"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}

const flower = `<g id="wc-lotus">
  <ellipse cy="8" rx="21" ry="5" fill="#040f23" opacity=".5"/>
  <path d="M0 7Q-17 5-14-10Q-5-9 0-1Q4-10 14-10Q17 5 0 7" fill="url(#wc-rose)" stroke="#ffab7d"/>
  <path d="M0 6Q-12-5 0-14Q12-5 0 6" fill="#ff855b" stroke="#ffe193"/>
  <ellipse rx="12" ry="8" fill="#bb351f"/><ellipse rx="10" ry="6" fill="#ffbc40"/>
  <ellipse cy="-5" rx="23" ry="23" fill="url(#wc-fire)"/>
  <path d="M0 3C-8 0-2-7 2-14C1-7 9-2 0 3" fill="#fff6b3"/>
  <path d="M0 8Q-16 13-21-3Q-9-5 0 8Q10-5 21-3Q15 13 0 8" fill="url(#wc-rose)" stroke="#ffd089"/>
  <path d="M0 9Q-13 10-12-1Q-4 0 0 7Q4 0 12-1Q13 10 0 9" fill="url(#wc-rose)" stroke="#ffdf8f"/>
  <path d="M0 11Q-10 6 0-1Q10 6 0 11" fill="url(#wc-rose)" stroke="#ffdd9a"/>
  <path d="M-9 10Q0 14 9 10" stroke="#ffc156" fill="none"/>
</g>`;

const lantern = `<g id="wc-paper">
  <circle r="31" fill="url(#wc-coral)" opacity=".55"/>
  <path d="M0-25V25" stroke="#efae58"/><path d="M-2 25L0 16L2 25Z" fill="#fb6c43"/>
  <rect x="-10" y="-12" width="20" height="24" rx="9" fill="url(#wc-vermilion)" stroke="#ffb75b"/>
  <ellipse rx="5" ry="12" fill="none" stroke="#b83932"/><ellipse rx="9" ry="10" fill="url(#wc-fire)"/>
  <path d="M-6-12H6M-6 12H6" stroke="#481f25" stroke-width="4"/><path d="M-6-11H6M-6 11H6" stroke="#ffe380" stroke-width="1.5"/>
  <circle cy="16" r="2" fill="#ffc54b"/>
</g>`;

const willow = `<g id="wc-willow">
  <path d="M-1 6Q6 39-2 101" fill="none" stroke="#468d80"/>
  ${repeat(9, i => `<path d="M0 0Q-10 8-7 21Q-1 13 0 0" fill="${['#4BB3A0','#2a9382','#91d2a0'][i % 3]}" transform="translate(${i < 6 ? 2 : 0} ${7 + 10 * i}) scale(${i % 2 ? -1 : 1} 1)"/>`)}
  <path d="M0 101q-5 7-1 8t1-8" fill="#c9ffeb"/>
</g>`;

const leaves = `<g id="wc-pad"><path d="M-4 0L-19-2C-20 9 13 11 19 1C22-6-4-12-16-5Z" fill="url(#wc-leaf)" stroke="#478f7b"/>
  <path d="M-4 1L6-5M-4 1L12 3M-4 1L-7 6" opacity=".6" stroke="#88b882"/><ellipse cx="7" cy="-2" rx="2" ry="1" fill="#aeffea"/></g>
  <g id="wc-reeds"><path d="M0 0Q-2-26-23-48Q-2-33 3-15Q1-50 14-66Q5-40 6-20Q14-35 27-38Q10-23 6 0Z" fill="url(#wc-leaf)"/>
  <path d="M-9 1Q-14-16-27-22Q-12-21-6-9Q-9-25-6-35Q0-21-3 0" fill="#267668"/></g>`;

const riverMarks = `<pattern id="wc-current" width="154" height="114" patternUnits="userSpaceOnUse">
  <g stroke-linecap="round" fill="none" stroke="#61d5cd">
    <path d="M10 32q8-2 16 0t17 0m7-2h5m-30 6h7m55 19q7 2 15 0t19 0m-21-3h10M47 86q20 3 30-1m-23 5h6M97 17h16m3 2h6M6 100h17m2-2h3" opacity=".23"/>
    <path d="M12 48h7m3 0h2m44-38h9m8 17h4m15 54h14m-10 3h5m14 15h6M47 61h7" opacity=".32"/>
    <path d="M10 66q20-5 44 0t42 0M19 12q18 3 38 0m31 83q33 4 57-2" opacity=".06" stroke-width="4"/>
  </g></pattern>
  <pattern id="wc-tile" width="7" height="18" patternUnits="userSpaceOnUse"><path d="M0 0h7v18H0Z" fill="#132e42"/><path d="M2 0V18" stroke="#416579" stroke-width="2"/><path d="M4 0V18" stroke="#061f35"/></pattern>
  <pattern id="wc-window" width="15" height="25" patternUnits="userSpaceOnUse"><path fill="url(#wc-light)" d="M0 0H15V25H0Z"/><path d="M1 0V25M7 0V25M0 6H15M0 20H15" stroke="#833932" stroke-width="2"/></pattern>`;

export const defs = `<defs>
  ${wash('river','#17455e','#166673','#105264','#11475f','#0b394f','#0d2840')}
  ${wash('rose','#ffcb8f','#ff7162','#e42c51','#9c2144')}
  ${wash('vermilion','#a92b30','#ff6546','#ce2536')}
  ${wash('leaf','#86c992','#308d77','#104756')}
  ${wash('light','#ffe390','#f8a444','#b94d34')}
  ${wash('sky','#0c203b','#16536a','#84baa8')}
  ${wash('stone','#fff6dc','#dbdabd','#a3bcb5','#749a9d')}
  ${wash('foot','#b8d3c8','#5d8a89','#173847')}
  ${wash('gold','#fff6bf','#ffcf6c','#db8535')}
  ${wash('dock','#0c3348','#0d2840','#071f34')}
  ${halo('fire','#ffdc52')}${halo('coral','#ff6728')}${halo('mist','#64ece2')}
  ${flower}${lantern}${willow}${leaves}${riverMarks}
  <path id="wc-star" d="M0-6Q1-1 5 0Q1 1 0 6Q-1 1-5 0Q-1-1 0-6" fill="#fff1ab"/>
  <g id="wc-bell"><path d="M0-10V-4" stroke="#cc4e26" stroke-width="3"/><circle cy="4" r="2.4" fill="#ff9735"/>
  <path d="M-7 3C-4 0-6-6 0-6S4 0 7 3Z" fill="url(#wc-gold)" stroke="#903f1a"/><path d="M-3 0Q-3-4 0-4M-6 3H6" fill="none" stroke="#fff4a7"/></g>
</defs>`;

const skyline = `<g fill="#103a4d">
  <path d="M254 64L333 27L370 44L392 32L480 66" opacity=".57"/>
  <path d="M352 65L416 39L438 46L488 13L543 52V71Z" opacity=".6"/>
  ${repeat(3, i => `<g transform="translate(406 ${22 + i*14}) scale(${.64 + i*.2})"><path d="M-27 0Q-10 0 0-14Q10 0 27 0L18 5H12V19H-12V5H-18Z"/><path stroke="#ffda7c" stroke-width="3" d="M-7 8v5M0 8v5M7 8v5"/></g>`)}
  <path d="M406 21V5" stroke="#103a4d" stroke-width="2"/><path d="M275 69Q297 43 330 58T389 54Q411 60 450 50T527 48V73Z" fill="#0a293c"/>
</g>`;

export const sky = `<rect width="800" height="74" fill="url(#wc-sky)"/>
  <circle cx="375" cy="34" r="51" fill="url(#wc-fire)" opacity=".6"/><circle cx="375" cy="34" r="23" fill="#ffedb1"/>
  ${skyline}
  <path d="M322 21q7 0 9 5q1-5 8-6m1 11q6 0 7 4q2-5 7-5m76-13q5 1 6 4q2-4 6-5" stroke="#102d40" fill="none" stroke-width="1.6"/>
  <path d="M348 44H390M325 48H369M428 35H464M439 39H474" stroke="#fff6dc" opacity=".55" stroke-linecap="round"/>
  <path fill="url(#wc-dock)" d="M0 0H242Q278 9 296 44Q302 60 335 66H460Q492 58 503 31Q509 10 544 0H800V74H0Z"/>
  <path d="M0 67H800" stroke="#4aa8a2" stroke-width="2"/><path d="M0 70H800" stroke="#061f33" stroke-width="4"/>`;

function house(y: number, w: number): string {
  return `<g transform="translate(0 ${y})">
    <path d="M0 0H${w}V81H0Z" fill="#492d33"/><path d="M0 12H${w-6}V51H0Z" fill="url(#wc-window)"/>
    <path d="M0 46H${w+5}M0 63H${w+5}M${w-5} 0V80M22 0V80" stroke="#803e30" stroke-width="5"/>
    <path d="M0 45H${w+6}M0 62H${w+6}" stroke="#e58644" stroke-width="2"/>
    <path d="M0-29Q${w-13} 1 ${w+18}-16L${w} 8L0 10Z" fill="#06172b"/>
    <path d="M0-36Q${w-9}-3 ${w+18}-18Q${w+7} 5 0 0" fill="url(#wc-tile)" stroke="#193953" stroke-width="2"/>
    <path d="M0-36Q${w-9}-3 ${w+18}-18" fill="none" stroke="#96c5bb" stroke-width="2"/>
    ${use('paper',w+7,17,.86)}
  </g>`;
}

function shore(right: boolean): string {
  return `<g${right ? ' transform="translate(800 0) scale(-1 1)"' : ''}>
    <path d="M0 67H86V453H0Z" fill="#0b3546"/>
    <path d="M2 100H45V331H0Z" fill="#081f34"/>
    ${house(right ? 120 : 145, 52)}${house(right ? 210 : 235, 38)}
    ${repeat(12,i=>`<path d="M${i%3*6} ${(right?293:317)+i*6}h${35-i*2}m4 0h6" stroke="#f9af53" opacity="${.48-i*.035}" stroke-width="${i%2+1}"/>`)}
    <path d="M-8 264Q8 207 12 119Q9 87-5 67H90Q36 75 25 117L16 213Z" fill="#082838"/>
    <path d="M0 226Q20 107 15 93T53 70" stroke="#296060" stroke-width="5" fill="none"/>
    <path d="M0 71Q53 56 87 71Q26 77 7 113" fill="#104342"/>
    ${repeat(6,i=>use('willow',11+i*13,62,[1.13,.75,.48,.69,1.04,.57][right?5-i:i]))}
    <path d="M0 441Q17 385 35 367L49 389L85 402L90 461H0" fill="#072639"/>
    ${use('reeds',20,416,1.2)}${use('reeds',55,432,.76)}
    ${use('pad',38,426,1.4)}${use('pad',9,436)}${use('pad',65,444,1.15)}${use('pad',14,400,.82)}
    ${use('lotus',right?32:41,415,.8)}${use('lotus',right?64:13,438,.47)}
    <path d="M84 70H92V450H84Z" fill="#092535"/><path d="M86 71V449M92 72V449" stroke="#53ad9e" stroke-width="1.5"/>
    ${repeat(19,i=>`<path d="M87 ${95+i*19}h5" stroke="#c3f9da" stroke-width="2"/>`)}
  </g>`;
}

export const banks = `<rect y="71" width="800" height="385" fill="url(#wc-river)"/>` + shore(false) + shore(true);
