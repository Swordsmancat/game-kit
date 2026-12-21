import { cells } from './core/game';

export const cx = (i: number) => 64 + i % 4 * 128;
export const cy = (i: number) => 64 + Math.floor(i / 4) * 128;

const nest = `<g id="th61-grass" stroke-linejoin="round" stroke-linecap="round">
  <ellipse cy="7" rx="60" ry="54" fill="#0c191b" opacity=".72"/>
  <path d="M-57 7Q-63-31-35-38L-43-46L-22-42Q-1-54 20-40L35-47L32-37Q62-24 56 12Q56 53 10 57L14 60Q-50 61-57 7Z" fill="url(#th61-moss)" stroke="#1b3931" stroke-width="2"/>
  <ellipse cy="3" rx="50" ry="42" fill="#a8bf6a"/>
  <ellipse cy="5" rx="48.5" ry="41" fill="url(#th61-bed)"/>
  <path d="M-42 12Q-46-21-19-28M-7-31Q29-34 40-5M-37 22Q-10 51 28 31" fill="none" stroke="#a0b764" opacity=".25" stroke-width="3"/>
  <path d="M-56-9Q-51-44-18-43L-33-35Q-46-30-56-9M-51 27Q-41 38-18 40L-30 34Q-10 39 15 35L7 41Q43 34 55 13Q49 44 14 49Q-36 59-51 27" fill="#77aa65"/>
  <path d="M-56 18Q-40 37-29 35Q-52 27-47 4Q-40 29-16 41L-40 38Z" fill="#aacb79"/>
  <path d="M-35 44Q-15 56 8 46L-5 44Q24 43 44 30Q30 48 11 49M-1-43Q17-46 39-30M-41-29Q-26-41-9-40" fill="none" stroke="#d9cf7e" stroke-width="2.3"/>
  <path d="M38 32Q53 20 47 5Q34 13 38 32M42 32Q56 33 60 17Q49 15 42 32" fill="#91df94" stroke="#294b38" stroke-width="1.4"/>
  <path d="M40 29l5-16m-2 17 11-9" stroke="#48794b" stroke-width="1.2"/>
  <path d="M-51-18l-6-9m9 3 2-10m-6 12-8-3" stroke="#7caf69" stroke-width="2.4"/>
  <circle cx="29" cy="40" r="3" fill="#ffd779"/><circle cx="34" cy="36" r="2" fill="#ffb760"/>
</g>`;

const defs = `<linearGradient id="th61-night" x2="0" y2="1">
  <stop stop-color="#152738"/><stop offset=".45" stop-color="#285452"/><stop offset="1" stop-color="#102c2b"/>
</linearGradient>
<linearGradient id="th61-log" x2="0" y2="1"><stop stop-color="#ffd08a"/><stop offset=".24" stop-color="#e9954e"/><stop offset="1" stop-color="#955031"/></linearGradient>
<linearGradient id="th61-moss" x2=".2" y2="1"><stop stop-color="#a5c374"/><stop offset=".4" stop-color="#6b9959"/><stop offset="1" stop-color="#284937"/></linearGradient>
<radialGradient id="th61-bed" cy=".7" r=".69"><stop stop-color="#556942"/><stop offset=".76" stop-color="#3c5437"/><stop offset="1" stop-color="#203b2c"/></radialGradient>
<radialGradient id="th61-light"><stop stop-color="#ffe178" stop-opacity=".56"/><stop offset="1" stop-color="#ffd066" stop-opacity="0"/></radialGradient>
<radialGradient id="th61-hole"><stop stop-color="#36554a"/><stop offset="1" stop-color="#172b2a"/></radialGradient>
<path id="th61-star" d="M0-7Q0 0 5 0Q0 0 0 7Q0 0-5 0Q0 0 0-7" fill="#ffe5a3"/>
<g id="th61-frond" stroke-linecap="round">
  <path d="M0 0Q17-15 49-21" stroke="#385933" stroke-width="4" fill="none"/>
  <path d="M3-2Q3-28 21-30Q25-13 3-2M21-12Q22-35 39-36Q41-19 21-12M34-17Q54-37 69-23Q57-11 34-17" fill="#73bc73" stroke="#224937" stroke-width="2"/>
  <path d="M11-6Q29-11 37 3Q23 13 11-6M30-15Q50-17 56-5Q39 1 30-15" fill="#45895c" stroke="#204337" stroke-width="2"/>
  <path d="M6-7l10-17m10 8 9-15m8 12 19-5" stroke="#9cda81" stroke-width="2"/>
</g>
<g id="th61-cap" stroke="#5d342b" stroke-width="2.2" stroke-linejoin="round">
  <path fill="#ffe4ad" d="M-4-7Q-4 10-8 16Q0 20 10 15L6-7"/>
  <path fill="#e96a46" d="M-18 0C-16-19 8-27 19-4Q18 3-18 0Z"/>
  <ellipse cx="-6" cy="-10" rx="4.5" ry="3.5" fill="#ffe5ba" stroke="none"/><circle cx="7" cy="-7" r="2.8" fill="#ffe5ba" stroke="none"/>
</g>
${nest}`;

const trunks = [12, 77, 170, 288, 420, 533, 590, 759].map((x, i) =>
  `<path d="M${x} 0l${i % 2 ? -30 : 30} 166-16 400" fill="none" stroke="#0b242a" opacity=".38" stroke-width="${17 + i * 4}"/>`).join('');
const specks = Array.from({ length: 44 }, (_, i) =>
  `<circle fill="#ffe79b" opacity=".${3 + i % 7}" r="${i % 3 === 1 ? 1.8 : 1}" cx="${(13 + i * 127) % 800}" cy="${(9 + 13 * i) % 71}"/>`).join('');
const frames = `<g stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 156Q0 78 56 74Q148 64 246 71Q376 63 485 72Q560 64 564 134L561 283Q553 397 567 454L596 489Q530 496 478 487Q215 501 77 487L-18 496Q22 453 15 395L7 281Z" stroke="#241d21" stroke-width="7" fill="url(#th61-log)"/>
  <path d="M25 446Q13 400 23 316L17 235Q26 186 19 160Q11 85 67 83Q149 69 245 80Q452 70 520 83Q551 90 553 129L550 325Q545 437 560 465L525 477Q350 490 248 480Q110 490 42 474Z" fill="none" stroke="#703e2b" stroke-width="3"/>
  <path d="M34 87Q89 67 186 76M265 75Q405 64 520 78M14 185L10 249M556 111Q561 161 555 209M450 484L511 481" stroke="#ffdc97" stroke-width="3.5" fill="none"/>
  <path d="M26 124Q29 83 67 85H507Q548 87 549 126L546 433Q546 474 509 475H65Q28 476 29 437Z" fill="url(#th61-hole)" stroke="#4e2b23" stroke-width="6"/>
  <path d="M14 305l7 83-9-25M102 72l29 10-10-12M324 70l-18 5 6-7M236 486l21-10-8 12M553 267l5-36 3 58M35 473l-16 3 11-14" fill="#713b2b"/>
  <path d="M560 218Q582 180 591 111L622 142L693 161Q747 105 783 64Q763 157 777 205L802 217Q801 252 769 244L612 245Q588 256 559 271Z" fill="#633225" stroke="#311f20" stroke-width="4"/>
  <path d="M578 244H774L781 454Q783 485 750 484H596Q570 479 575 451Z" fill="#372a25" stroke="#1b2222" stroke-width="5"/>
  <path d="M581 250H770L774 453Q774 478 751 477H596Q578 473 580 449Z" fill="#283b32" stroke="#98613c" stroke-width="5"/>
  <path d="M578 252H769L771 270Q693 278 579 271Z" fill="#543526"/>
</g>`;

const moss = `<use href="#th61-frond" transform="translate(4 108) rotate(-23)"/>
  <use href="#th61-frond" transform="translate(539 94) scale(-.9 .9) rotate(7)"/>
  <use href="#th61-frond" transform="translate(556 107) rotate(-40)"/>
  <use href="#th61-frond" transform="translate(789 113) scale(-.85 .85) rotate(-24)"/>
  <use href="#th61-frond" transform="translate(8 488) rotate(-22)"/>
  <use href="#th61-frond" transform="translate(585 484) scale(-1 1) rotate(23)"/>
  <use href="#th61-frond" transform="translate(787 491) rotate(-92)"/>
  <use href="#th61-cap" transform="translate(26 466) rotate(-24)"/>
  <use href="#th61-cap" transform="translate(49 476) scale(.7) rotate(12)"/>
  <use href="#th61-cap" transform="translate(559 460) scale(.82) rotate(14)"/>
  <use href="#th61-cap" transform="translate(772 478) rotate(15)"/>`;

const nests = cells.map(i => `<use href="#th61-grass" transform="translate(${cx(i)} ${cy(i)}) rotate(${(i * 7 % 11) - 5})"/>`).join('');

export const forest = `<defs>${defs}</defs><rect width="800" height="560" fill="url(#th61-night)"/>
  ${trunks}${specks}${frames}<g transform="translate(32 88)">${nests}</g>${moss}
  <path d="M-10 502Q94 487 204 498T444 497Q657 486 810 501V569H-10Z" fill="#0f282b"/>
  <path d="M19 501Q124 490 233 500M568 497Q695 489 781 501" fill="none" stroke="#486c53" stroke-width="2"/>
  <use href="#th61-frond" transform="translate(-8 559) scale(.98) rotate(-14)"/>
  <use href="#th61-frond" transform="translate(808 559) scale(-.98 .98) rotate(-14)"/>`;
