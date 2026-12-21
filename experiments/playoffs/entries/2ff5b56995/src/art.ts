import type { Guest } from './core/game';

const faces: Record<Guest,string> = {
  鸮: `<path fill="url(#th-plum)" d="M-31 -27Q-19 -25 -15 -19Q0 -25 15 -19Q19 -25 31 -27L28 -10C40 24 17 29 0 29S-40 24 -28 -10Z"/>
    <path fill="#ffe2b3" stroke="none" d="M0 -7C-17 -32 -38 2 -20 13Q-11 18 0 21Q11 18 20 13C38 2 17 -32 0 -7"/>
    <path fill="#ffa338" stroke-width="1.5" d="M-5 6Q0 1 5 6L0 13Z"/>
    <path stroke="#e4b5dc" stroke-width="2" d="M-9 -16l3 3m4 -5 3 3m4 0 3 -3"/>`,
  兔: `<path fill="#fff0d9" d="M-19 -14C-39 -52 -9 -57 -6 -19H5C6 -60 39 -50 18 -14C46 18 16 28 0 28S-45 18 -19 -14Z"/>
    <path stroke="#eda29d" stroke-width="5" d="M-14 -21L-19 -35M13 -22L17 -36"/>
    <path fill="#cc7268" stroke="none" d="M-4 5Q0 2 4 5L0 9Z"/>
    <path stroke-width="1.6" fill="none" d="M-6 10Q-3 13 0 9Q3 13 6 10"/>`,
  鼠: `<g fill="#a6c6cd"><circle r="16" cx="-20" cy="-15"/><circle r="16" cx="20" cy="-15"/></g>
    <g fill="#f5a9ab" stroke="none"><circle r="10" cx="-20" cy="-15"/><circle r="10" cx="20" cy="-15"/></g>
    <path fill="#b7d7d7" d="M-27 2C-26 -24 26 -24 27 2Q29 23 0 27Q-29 23 -27 2Z"/>
    <path fill="#fff5db" stroke="none" d="M-20 15Q0 -4 20 15Q0 35 -20 15"/>
    <ellipse rx="5" ry="3.5" cy="6" fill="#714449" stroke-width="1.5"/>
    <path stroke-width="1.8" d="M-20 8l-13 -3m14 7 -13 3M20 8l13 -3m-14 7 13 3"/>`,
  熊: `<g fill="#a65b39"><circle cx="-22" cy="-17" r="12"/><circle cx="22" cy="-17" r="12"/></g>
    <path fill="url(#th-honey)" d="M-30 4C-30 -32 30 -32 30 4Q32 29 0 29Q-32 29 -30 4Z"/>
    <ellipse cy="11" rx="15" ry="11" fill="#ffdfa0" stroke="none"/>
    <path fill="#542d29" stroke="none" d="M-6 6C-5 1 5 1 6 6Q6 10 0 10Q-6 10 -6 6"/>
    <ellipse rx="4" ry="3.5" cy="15" fill="#632c26" stroke-width="1"/>`,
};

const dyes: Record<string,string[]> = {
  plum:['#b780b9','#654778'], honey:['#edac57','#ad5c2e'], bark:['#a4613b','#5e3026'],
  den:['#341f28','#905334'], sky:['#0a2534','#31695d'], glass:['#28426a','#57b2a0'],
  quilt:['#57ac96','#216961'], rail:['#e3a85b','#91502e'], lamp:['#fff5a5','#ed8739'],
};

export const definitions = `<defs>${Object.entries(dyes).map(([id,[a,b]])=>`<linearGradient id="th-${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}
  <radialGradient id="th-glow"><stop stop-color="#ffce53" stop-opacity=".68"/><stop offset="1" stop-color="#ff9233" stop-opacity="0"/></radialGradient>
  ${Object.entries(faces).map(([kind, shape])=>`<g id="th-${kind}" stroke="#41242a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shape}
    <g fill="#ff827e" stroke="none" opacity=".68"><ellipse rx="5" ry="2.8" cx="-19" cy="7"/><ellipse rx="5" ry="2.8" cx="19" cy="7"/></g></g>`).join('')}
  <g id="th-awake" fill="#30202a"><ellipse cx="-12" rx="3.7" ry="5"/><ellipse cx="12" rx="3.7" ry="5"/><g fill="white"><circle cx="-13" cy="-2" r="1.5"/><circle cx="11" cy="-2" r="1.5"/></g></g>
  <path id="th-sleep" stroke="#381f29" stroke-width="3" stroke-linecap="round" d="M-17 -1q5 6 10 0m14 0q5 6 10 0" fill="none"/>
  <path id="th-sad" stroke="#381f29" stroke-width="3" stroke-linecap="round" d="M-17 -2l9 4 -8 2M17 -2l-9 4 8 2" fill="none"/>
  <path id="th-heart" d="M0 10C-23 -4 -6 -16 0 -7C6 -16 23 -4 0 10Z" fill="#95ef98" stroke="#234232" stroke-width="2"/>
  <g id="th-break"><path d="M-1 10C-23 -4 -6 -16 -1 -7L-5 -1L0 1ZM2 10C23 -4 6 -16 2 -7L-1 -2L4 0Z" fill="#ff8b83" stroke="#632833" stroke-width="2"/></g>
  <g id="th-leaf"><path d="M0 0Q0 -24 29 -18Q23 6 0 0" fill="#439364" stroke="#153f37" stroke-width="2"/><path d="M0 0L21 -13" stroke="#90cd74" stroke-width="2"/></g>
  <g id="th-window"><path d="M-33 16V-12a33 31 0 0 1 66 0V16Z" fill="url(#th-glass)" stroke="#562c26" stroke-width="6"/><path fill="#fff2b9" d="M-6 -36a14 14 0 1 0 14 19Q-10 -15 -6 -36"/><path fill="#23565a" d="M-32 10l10 -24 11 24 23 -12 8 -23 11 28v13h-63"/><path stroke="#bc7543" stroke-width="4" d="M0 -43V17M-32 -10H32"/></g>
  <g id="th-bed"><rect x="-40" y="-19" width="80" height="57" rx="13" fill="#6f382b" stroke="#3a2323" stroke-width="3"/><rect x="-36" y="-17" width="72" height="36" rx="12" fill="#e8b67c"/><path d="M-33 -9Q-34 -16 -26 -14Q0 -10 26 -14Q34 -16 33 -9L31 8H-31Z" fill="#fff0c8"/><use href="#th-quilt-top"/></g>
  <g id="th-quilt-top"><rect x="-38" y="12" width="76" height="25" rx="7" fill="url(#th-quilt)" stroke="#30292a" stroke-width="2"/><path d="M-29 23l8 8 8 -8 8 8 8 -8 8 8 8 -8 8 8" stroke="#89d5a5" stroke-width="1.5" opacity=".7" fill="none"/><rect x="-39" y="10" width="78" height="10" rx="5" fill="#9bdbb7" stroke="#29594e" stroke-width="2"/><path d="M-33 13H29" stroke="#dbf6c8" stroke-width="2"/></g>
  <g id="th-cone" stroke="#5a3020" stroke-width="2" fill="#d17e39"><path d="M0 -17l4 -8" stroke="#ba873e" stroke-width="5"/><path d="M0 -19Q-28 -11 0 23Q28 -11 0 -19Z" fill="#feb75f"/><path d="M-12 -9l6 6 6 -6 6 6 6 -6M-11 0l6 6 5 -6 5 6 6 -6M-7 10l7 5 7 -5"/></g>
</defs>`;

export const forest = `<rect width="800" height="560" fill="url(#th-sky)"/>
  <path fill="#153938" d="M510 468L545 275L555 330L578 224L626 416L661 271L685 410L749 198L766 293L800 113V560H510Z"/>
  ${Array.from({length:32},(_,i)=>`<circle cx="${528+i*67%272}" cy="${i*137%550}" r="${1+i%3*.65}" fill="#ffea89" class="th-fire" style="animation-delay:-${i*.35}s"/>`).join('')}
  <path fill="url(#th-bark)" stroke="#352328" stroke-width="7" d="M-6 -24H570Q504 112 539 296Q521 487 584 570H-10Z"/>
  <path fill="none" stroke="#4e2a24" stroke-width="5" d="M14 0Q-8 153 14 277T4 560M533 0Q507 73 524 260T541 545M28 0Q8 90 25 150T21 373Q7 515 32 560"/>
  ${[0,1,2].map(y=>`<g transform="translate(269 ${128+y*147})"><rect x="-244" y="-69" width="488" height="135" rx="41" fill="url(#th-den)" stroke="#482529" stroke-width="6"/><path d="M-237 -23Q-237 -61 -201 -61H201Q237 -61 237 -23" stroke="#27171e" fill="none" stroke-width="7"/>
    <use href="#th-window" x="-132" y="-10"/><use href="#th-window" x="132" y="-10"/>
    <path d="M-82 -53Q0 -22 82 -53" fill="none" stroke="#be8c53" stroke-width="2"/>
    ${[-72,-36,0,36,72].map(x=>`<g transform="translate(${x} ${-38-x*x/425})"><circle r="22" fill="url(#th-glow)"/><circle r="4" fill="#ffdf80"/></g>`).join('')}
    <rect x="-236" y="41" width="472" height="20" rx="10" fill="url(#th-rail)" stroke="#482626" stroke-width="3"/><path stroke="#59342c" stroke-width="6" stroke-linecap="round" d="M-178 51H178"/>
    ${[-132,-44,44,132].map(x=>`<use href="#th-bed" x="${x}" y="4"/><circle cx="${x}" cy="51" r="6" fill="#f5bd66" stroke="#612f27" stroke-width="3"/>`).join('')}</g>`).join('')}
  ${[0,1,2,3].map(i=>`<g transform="translate(8 ${47+i*148})"><use href="#th-leaf"/><use href="#th-leaf" transform="rotate(75)"/><g transform="translate(520 0) scale(-1 1)"><use href="#th-leaf"/><use href="#th-leaf" transform="rotate(75)"/></g></g>`).join('')}
  <g transform="translate(581 42)"><circle r="64" fill="url(#th-glow)"/><path d="M0 -18v-30" stroke="#151f28" stroke-width="4"/><path fill="url(#th-lamp)" stroke="#522c25" stroke-width="3" d="M-17 -14H17L13 17H-13Z"/><path fill="#874830" stroke="#39232a" stroke-width="3" d="M-20 -14L0 -28L20 -14ZM-15 17H15V22H-15Z"/><path fill="#fffed5" d="M0 -8Q16 13 0 14Q-12 12 0 -8"/></g>`;
