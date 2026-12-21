// Sprites are drawn around their own origin so that the perch stays fixed while wings move.
export const creatures = `
<linearGradient id="dk-pearl" x2=".35" y2="1"><stop stop-color="#fff"/><stop offset=".58" stop-color="#fff4de"/><stop offset="1" stop-color="#e4a779"/></linearGradient>
<linearGradient id="dk-jade" x2=".35" y2="1"><stop stop-color="#e1fc81"/><stop offset=".48" stop-color="#a9db79"/><stop offset="1" stop-color="#4ba977"/></linearGradient>
<linearGradient id="dk-plume" x2=".2" y2="1"><stop stop-color="#755990"/><stop offset=".55" stop-color="#41345f"/><stop offset="1" stop-color="#241830"/></linearGradient>
<linearGradient id="dk-ember" x2="0" y2="1"><stop stop-color="#fff396"/><stop offset=".42" stop-color="#ffb335"/><stop offset="1" stop-color="#ff5342"/></linearGradient>
<g id="dk-spark"><path d="M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7" fill="#fff9cb"/></g>
<g id="dk-fire">
 <path d="M-1 11Q-15 7 -8 -6L-5 -1Q-1 -4 -2 -14Q8 -8 6 0L9 -4Q14 8 -1 11" fill="url(#dk-ember)" stroke="#ff7052" stroke-width="1.6"/>
 <path d="M0 10Q-7 8 -3 1L-1 4L2 -4Q8 5 0 10" fill="#fff9ba"/>
</g>
<g id="dk-egg">
 <path d="M0 -22C-12 -22 -21 2 -14 13C-9 23 10 23 15 12C20 1 11 -22 0 -22Z" fill="url(#dk-pearl)" stroke="#522d3f" stroke-width="2.4"/>
 <g fill="#ffd76c" stroke="#ec9c3f" stroke-width="1"><ellipse cx="-7" cy="3" rx="5" ry="6"/><ellipse cx="6" cy="-10" rx="3.4" ry="4"/><path d="M10 4Q14 6 12 11Q8 16 5 12Q3 6 10 4"/></g>
 <path d="M-10 -8L-7 -13" stroke="white" stroke-width="3.5" stroke-linecap="round"/>
</g>
<g id="dk-head" stroke="#332338" stroke-width="2.6" stroke-linejoin="round">
 <path d="M-9 -19Q-18 -21 -20 -32Q-19 -37 -15 -33L-2 -24M9 -23Q13 -27 15 -34Q22 -37 20 -19" fill="url(#dk-ember)"/>
 <path d="M-12 -14L-25 -21L-22 -10L-26 -9Q-19 -1 -10 -6" fill="#81c776"/>
 <path d="M-16 -5C-19 -22 -7 -28 5 -27C21 -27 23 -16 23 -9C32 -7 32 5 21 9Q3 17 -10 8Q-16 4 -16 -5Z" fill="url(#dk-jade)"/>
 <path d="M-11 -16Q-8 -22 1 -23" fill="none" stroke="#efffa4" stroke-linecap="round"/>
 <g class="dk-eyes" fill="#fffde4" stroke-width="1.6">
  <ellipse cx="0" cy="-10" rx="6.4" ry="8.4"/><ellipse cx="17" cy="-10.5" rx="4.4" ry="6.7"/>
  <g fill="#241830" stroke="none"><ellipse cx="1.9" cy="-9" rx="4.1" ry="6.1"/><ellipse cx="18.5" cy="-10" rx="3" ry="5.1"/></g>
  <g fill="white" stroke="none"><circle cx="1" cy="-12" r="2"/><circle cx="18" cy="-12.5" r="1.5"/></g>
 </g>
 <path d="M-4 3Q0 -2 8 -2Q23 -11 28 -3Q34 9 13 11Q-1 11 -4 3" fill="#e9f595" stroke="none"/>
 <g fill="#392437" stroke="none"><circle cx="13" cy="-2" r="1.55"/><circle cx="23" cy="-3" r="1.3"/><ellipse cx="-8" cy="0" rx="4" ry="2.3" fill="#ff9978"/></g>
 <path d="M4 3Q13 6 20 3Q11 13 4 3" fill="#f57866" stroke-width="1.5"/>
 <path d="M6 4L8 8L10 4.5" stroke="none" fill="white"/>
</g>
<g id="dk-dragon" stroke="#332338" stroke-width="2.7" stroke-linejoin="round">
 <path d="M-11 23Q-29 31 -36 11Q-36 6 -33 7Q-23 19 -14 11" fill="#85c76d"/>
 <use href="#dk-fire" transform="translate(-35 4) rotate(-23) scale(.66)" stroke="none"/>
 <path d="M-15 11L-21 2L-13 1L-15 -7L1 -2" fill="#ff8e4f"/>
 <ellipse cx="-2" cy="13" rx="19" ry="16" fill="url(#dk-jade)"/>
 <ellipse cx="5" cy="16" rx="11" ry="11" stroke="none" fill="#ffeb9e"/>
 <path d="M13 17Q18 23 21 24Q24 31 12 30Q6 29 7 26M-15 19Q-25 30 -10 30H-6Q-2 27 -8 23" fill="#8fd577"/>
 <g class="dk-fin"><path d="M-12 14Q-29 4 -31 -11Q-11 -10 -7 4L-12 4Z" fill="#ff995f"/><path d="M-25 -6L-13 6" stroke="#c15346" stroke-width="2"/></g>
 <use href="#dk-head"/>
 <path d="M-9 9Q-6 21 3 17Q7 14 -2 11" fill="#a9db79" stroke-width="2"/>
</g>
<g id="dk-chick">
 <use href="#dk-head" transform="translate(-2 4) scale(.68)"/>
 <path d="M-15 4L-9 8L-6 2L1 10L9 3L11 9L16 5Q17 21 0 21Q-16 21 -15 4" stroke="#452c3b" stroke-width="2" fill="url(#dk-pearl)"/>
 <circle cx="-5" cy="13" r="3.3" fill="#ffd76c"/>
</g>
<g id="dk-crow" stroke="#1c142a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
 <path d="M-3 -6Q0 -19 -12 -22Q-14 -13 -9 -4M8 5L23 5L19 9L22 14L7 12" fill="#4d3969"/>
 <path d="M-17 4C-21 -11 -11 -19 -1 -16L-4 -21Q3 -20 6 -14L11 -17L9 -9C21 -6 18 13 6 16Q-13 19 -17 4Z" fill="url(#dk-plume)"/>
 <path d="M-14 -10Q-9 -16 -3 -14" fill="none" stroke="#af91c4" stroke-width="1.9"/>
 <path d="M-13 7Q-7 10 2 8L-1 13L-4 11L-7 14L-7 11L-11 11Z" fill="#876b98" stroke="none"/>
 <path d="M-15 -7L-3 -4Q-3 4 -10 3Q-16 2 -15 -7" fill="#fff4de" stroke-width="1.5"/>
 <circle cx="-11" cy="-2" r="2.5" fill="#241830" stroke="none"/>
 <path d="M-15 0Q-22 -1 -25 7L-10 5Z" fill="#ffd76c" stroke-width="1.8"/>
 <path d="M-23 7L-13 8L-10 5Z" fill="#ff8844" stroke-width="1.5"/>
 <g class="dk-wing">
  <path d="M4 5Q0 -5 10 -10L24 -19Q26 -12 21 -7L26 -9Q25 -2 20 0L24 0Q19 9 4 5Z" fill="url(#dk-plume)"/>
  <path d="M7 -4L18 -12M9 0L16 -4" stroke="#9175af" stroke-width="2.1"/>
 </g>
 <path d="M-4 16L-6 19M2 16L0 19" stroke="#ffba5d"/>
</g>
<g id="dk-alert">
 <path d="M0 14L-4 10C-16 8 -13 -12 0 -12C13 -12 16 8 4 10Z" fill="#ef4334" stroke="#ffdf86" stroke-width="2"/>
 <path d="M-2 -8H2L1.5 1H-1.5Z" fill="#fffbe5"/><circle cy="5" r="2.2" fill="#fffbe5"/>
</g>`;

const twigs = Array.from({ length: 20 }, (_, i) => `<path transform="rotate(${i * 18})" d="M-21 -49Q-7 -53 19 -48L10 -43Z" fill="${['#a14437', '#d57139', '#f8a542', '#964248'][i % 4]}" stroke="#522738" stroke-width="1.6"/>`).join('');

export function nest(hatched: boolean, stolen: number | null): string {
  const eggs = [[0, -17, 0], [-20, 8, -16], [20, 8, 16]] as const;
  return `<ellipse cy="5" rx="61" ry="59" fill="#1a0e21"/>
    <circle r="56" fill="#703043" stroke="#eca64e" stroke-width="2"/>
    <circle r="46" fill="#392036" stroke="#39192c" stroke-width="5"/>${twigs}
    <path d="M-42 14Q-10 48 38 17M-31 29Q-8 36 30 32" fill="none" stroke="#b96544" stroke-width="5" stroke-linecap="round"/>
    ${eggs.map(([x, y, rotation], i) => stolen && i === 0 ? '' : `<g transform="translate(${x} ${y}) rotate(${rotation})">
      <ellipse cy="18" rx="18" ry="7" fill="#281324" opacity=".65"/>
      <g class="${hatched ? 'dk-birth' : 'dk-rock'}" style="animation-delay:${i * (hatched ? .08 : .71)}s"><use href="#dk-${hatched ? 'chick' : 'egg'}"/></g>
    </g>`).join('')}
    <g class="dk-glint"><use href="#dk-spark" x="-28" y="-24"/><use href="#dk-spark" x="10" y="22"/></g>
    <path d="M-41 20Q-10 45 43 21L37 29Q-4 47 -41 20" fill="#da7734" stroke="#642837" stroke-width="2"/>`;
}
