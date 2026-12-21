import { size } from './core/game';

export const pitch = 71;
export const origin = 121;
export const dock = 40;

const tufts = Array.from({ length: 13 }, (_, i) => {
  const x = 102 + 33 * i;
  return `<g transform="translate(${x} 0)">
    <path d="M-18 499Q-24 ${519 + i % 4 * 3}-9 516Q4 535 11 515Q28 518 19 498" fill="url(#pf22-moss)"/>
    <path d="M-17 95Q-20 ${72 + i % 3 * 3}-6 80Q7 65 12 82Q24 77 21 95" fill="#61bd88"/>
    <path d="M-12 80l4 2M-2 79l4-2M-9 511l4 2" stroke="#bded99" stroke-width="3" stroke-linecap="round"/>
  </g>`;
}).join('');

const sky = `<defs>
  <linearGradient id="pf22-sky" x1="0" x2=".28" y2="1">
    <stop stop-color="#222044"/><stop offset=".42" stop-color="#564889"/><stop offset=".78" stop-color="#ca79a5"/><stop offset="1" stop-color="#ffc085"/>
  </linearGradient>
  <linearGradient id="pf22-cloud" x2="0" y2="1"><stop stop-color="#ffeabe"/><stop offset=".26" stop-color="#ffd3bd"/><stop offset="1" stop-color="#c786ba"/></linearGradient>
  <linearGradient id="pf22-moss" x2="0" y2="1"><stop stop-color="#82d988"/><stop offset="1" stop-color="#218562"/></linearGradient>
  <linearGradient id="pf22-turf" x2=".3" y2="1"><stop stop-color="#218071"/><stop offset="1" stop-color="#134d58"/></linearGradient>
  <linearGradient id="pf22-crust" x2=".15" y2="1"><stop stop-color="#663659"/><stop offset="1" stop-color="#301e49"/></linearGradient>
  <g id="pf22-cloudbank">
    <path d="M-141 21Q-135-7-100-2Q-92-38-43-25C-28-85 48-86 56-34Q99-48 103-5Q148-6 151 30L155 89H-146Z" fill="url(#pf22-cloud)"/>
    <path d="M-42-25Q-21-41 2-26Q-24-34-39-11Q-73-33-88-12Q-79-35-42-25M29-53Q52-47 56-34Q78-42 93-25Q69-34 48-22Z" fill="#d491b3" opacity=".51"/>
  </g>
  <g id="pf22-sprig"><path d="M0 11Q-12 9-14-3Q-3-4 0 6Q3-5 15-6Q12 9 0 11" fill="#5bbd83"/>
    <path d="M0 0C-11-11 9-13 4-2C16-8 15 8 4 3C8 14-8 13-4 3C-15 8-13-9 0 0" fill="#fff7d8"/>
    <circle r="3.6" fill="#ffab43"/>
  </g>
  <g id="pf22-pocket"><ellipse rx="32" ry="30" fill="#123649" opacity=".25"/>
    <path d="M-26 13Q-34 7-30 0L-26 5L-22-4L-22 10M20 12Q21 1 30-2L27 8L33 8L23 15" fill="#48ad82" opacity=".72"/>
    <path d="M-21-19l-3-4m6 2 2-4M21 20l3 1" stroke="#6bc494" stroke-width="2.5" stroke-linecap="round" opacity=".53"/>
  </g>
</defs>
<rect width="800" height="560" fill="url(#pf22-sky)"/>
<path d="M550 0L42 560H223L581 0M637 0L423 560H506L655 0M728 0L752 560H800V490Z" fill="#ffd7bd" opacity=".07"/>
${Array.from({ length: 50 }, (_, i) => `<circle cx="${(i * 131 + 51) % 800}" cy="${(i * 73 + 13) % 465}" r="${i % 3 * .55 + .72}" fill="#ffeebf" opacity=".62"/>`).join('')}
<g class="pf22-spark"><use href="#pf22-star" x="21" y="55"/><use href="#pf22-star" x="505" y="12"/>
<use href="#pf22-star" x="556" y="29"/><use href="#pf22-star" x="776" y="71"/><use href="#pf22-star" x="539" y="211"/>
<use href="#pf22-star" x="13" y="287"/><use href="#pf22-star" x="742" y="24"/></g>
<circle cx="666" cy="118" r="181" fill="url(#pf22-glow)" opacity=".34"/>
<g opacity=".38"><use href="#pf22-cloudbank" transform="translate(810 109) scale(.72 .45)"/>
  <use href="#pf22-cloudbank" transform="translate(0 354) scale(.8)"/>
  <use href="#pf22-cloudbank" transform="translate(758 406) scale(1.42 1.05)"/>
</g>
<use href="#pf22-cloudbank" transform="translate(28 552) scale(1.15 .67)"/>
<use href="#pf22-cloudbank" transform="translate(716 540) scale(1.6 .87)"/>
<use href="#pf22-cloudbank" transform="translate(519 570) scale(.94 .68)"/>`;

const island = `<rect x="79" y="96" width="441" height="449" rx="39" fill="url(#pf22-crust)" stroke="#311f4b" stroke-width="4"/>
  <path d="M101 510L125 550L134 531L174 563L196 530L228 548L279 571L350 529L400 559L421 535L457 555L506 506" fill="#462749"/>
  <path d="M157 516L174 563L186 526M247 520L279 571L300 519M388 516L400 559L421 525M443 522L457 555L473 510" fill="#603454"/>
  <rect x="77" y="78" width="444" height="444" rx="32" fill="url(#pf22-moss)" stroke="#162e50" stroke-width="5"/>
  ${tufts}
  <rect x="82" y="82" width="434" height="434" rx="26" fill="url(#pf22-turf)" stroke="#399779" stroke-width="4"/>
  <rect x="86" y="86" width="426" height="426" rx="24" fill="none" stroke="#b3f490" stroke-opacity=".35" stroke-width="2" stroke-dasharray="2 6"/>
  ${Array.from({ length: size * size }, (_, i) => `<use href="#pf22-pocket" transform="translate(${origin + i % size * pitch} ${origin + Math.floor(i / size) * pitch}) scale(${i % 2 ? 1 : -1} 1)"/>`).join('')}
  <use href="#pf22-sprig" x="87" y="91"/><use href="#pf22-sprig" x="512" y="88"/><use href="#pf22-sprig" x="518" y="368"/>
  <use href="#pf22-sprig" x="80" y="234"/><use href="#pf22-sprig" x="84" y="509"/><use href="#pf22-sprig" x="224" y="517"/>
  <use href="#pf22-sprig" x="503" y="515"/>
  <path d="M107 515Q90 543 119 550T128 535Q120 535 121 542M484 518Q495 550 467 561" fill="none" stroke="#297962" stroke-width="4"/>
  <use href="#pf22-sprig" x="100" y="533"/><use href="#pf22-sprig" x="484" y="541"/>`;

export const backdrop = `${sky}<g class="pf22-island">${island}</g>
  <g transform="translate(${dock} ${dock})" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-10-10L7 7M-10-10H9M-10-10V9" stroke="#fff4cb" stroke-width="3" transform="rotate(180)"/>
    <use href="#pf22-star" x="-11" y="-11"/>
  </g>`;
