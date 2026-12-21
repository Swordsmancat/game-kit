const angles = (count: number, shape: string) => Array.from({ length: count }, (_, i) =>
  `<g transform="rotate(${360 * i / count})">${shape}</g>`).join('');

function gradient(id: string, a: string, b: string, c: string): string {
  return `<linearGradient id="px94-${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
}

export const sprites = `<defs>
${gradient('sky', '#222044', '#413772', '#8a689d')}
${gradient('rock', '#52467e', '#392e61', '#261e47')}
${gradient('leaf', '#d7ffb9', '#94e3ae', '#2ea89b')}
${gradient('frond', '#71d4ac', '#379f93', '#1a566c')}
${gradient('bud', '#ffd1bb', '#ff839b', '#ae366d')}
${gradient('budshade', '#ff99a0', '#e05180', '#8d2862')}
${gradient('silk', '#fff1c9', '#ff98a9', '#ed4e82')}
${gradient('gold', '#fff8b5', '#ffdf68', '#ff963c')}
${gradient('wing', '#fffef5', '#fff8de', '#a2e5dc')}
${gradient('mist', '#efbdd4', '#a59adc', '#716cae')}
<radialGradient id="px94-glow"><stop stop-color="#ffdf68" stop-opacity=".75"/><stop offset="1" stop-color="#ffbd57" stop-opacity="0"/></radialGradient>
<radialGradient id="px94-haze"><stop stop-color="#8381e3" stop-opacity=".5"/><stop offset="1" stop-color="#7060a9" stop-opacity="0"/></radialGradient>
<g id="px94-star"><path d="M0 -6Q.7 -.8 4.5 0Q.7 .8 0 6Q-.7 .8 -4.5 0Q-.7 -.8 0 -6" fill="#fff8de"/></g>
<g id="px94-leaf">
  <path d="M-2 0C-11 -14 -24 -10 -34 -6C-27 7 -12 10 -2 0Z" fill="url(#px94-leaf)" stroke="#24485c" stroke-width="1.2"/>
  <path d="M-3 0Q-17 4 -32 -6Q-22 4 -10 4Z" fill="#3ca399"/>
  <path d="M-4 0Q-17 2 -29 -4M-17 0L-22 -5M-13 0L-17 4" stroke="#277c77" stroke-width="1.2" fill="none" stroke-linecap="round"/>
  <path d="M-30 -6Q-22 -10 -16 -8" stroke="#e1ffbe" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  <circle cx="-23" cy="-5" r="1.6" fill="#fffbe3"/>
</g>
<g id="px94-isle">
  <ellipse cy="27" rx="36" ry="11" fill="#211b49" opacity=".22"/>
  <path d="M-33 15Q-30 27 -20 29L-16 35L-7 36L-1 43L6 37L13 36L17 31L24 30L33 16Z" fill="url(#px94-rock)" stroke="#221c4c" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M-31 18L-22 27L-15 28L-16 33L-9 31L-5 36L-1 41L-2 27L20 21Z" fill="#776399"/>
  <path d="M-31 18L-18 22L-14 26L-22 26M-2 28L2 33L-1 40M11 26L18 26L13 32" fill="#9784b6"/>
  <path d="M-27 20Q-28 31 -22 34M17 26Q15 36 21 37Q24 37 23 34" fill="none" stroke="#69bf9d" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M-23 33Q-18 32 -19 38Q-23 37 -23 33M16 29Q25 31 26 25Q19 25 16 29" fill="#87d8a7"/>
  <path d="M-34 15Q-30 7 -17 11Q-14 6 2 9Q23 5 34 15Q32 23 21 21Q16 30 4 25Q-2 32 -13 25Q-24 27 -26 22Q-34 22 -34 15Z" fill="url(#px94-frond)" stroke="#263451" stroke-width="1.6"/>
  <use href="#px94-leaf" transform="translate(0 13) rotate(17) scale(.86)"/>
  <use href="#px94-leaf" transform="translate(0 13) scale(-.93 .9) rotate(15)"/>
  <use href="#px94-leaf" transform="translate(-2 14) rotate(-17) scale(1.08 1)"/>
  <use href="#px94-leaf" transform="translate(1 15) scale(-1 1) rotate(-20)"/>
  <ellipse cy="13" rx="17" ry="7" fill="#1b4c63" opacity=".55"/>
  <circle cx="-12" cy="25" r="1.5" fill="#ceeeb2"/><circle cx="-8" cy="24" r="1" fill="#a4dba4"/>
</g>
<g id="px94-bud">
  <path d="M-3 14Q1 8 -3 0L4 1Q7 9 3 15Z" fill="#81c489" stroke="#245367" stroke-width="1.5"/>
  <path d="M0 10C-19 10 -23 -11 -10 -22Q-8 -19 -6 -19Q-4 -24 3 -28Q7 -23 8 -20L13 -22C22 -6 15 9 0 10Z" fill="url(#px94-budshade)" stroke="#44224e" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M1 6Q-17 -14 3 -27Q18 -11 1 6" fill="url(#px94-bud)"/>
  <path d="M-14 -15Q2 -13 9 5Q-8 15 -14 -4Q-16 -11 -14 -15" fill="url(#px94-budshade)"/>
  <path d="M-9 6Q-3 -12 14 -19Q19 2 2 8Z" fill="url(#px94-bud)"/>
  <path d="M-4 -14Q-3 -20 2 -23M0 -7Q5 -13 12 -16M-13 -14Q-10 -14 -7 -12" fill="none" stroke="#ffdcc4" stroke-width="2" stroke-linecap="round"/>
  <path d="M0 11Q-13 12 -19 -2Q-10 0 -4 5L-5 -2Q1 0 3 5Q8 1 18 0Q12 11 0 11" fill="url(#px94-leaf)" stroke="#23616b" stroke-width="1.3" stroke-linejoin="round"/>
  <path d="M-13 2Q-5 10 5 9" stroke="#a3efab" fill="none"/>
</g>
<g id="px94-curl" stroke-linejoin="round" stroke-linecap="round">
  <path d="M7 8C7 13 17 13 18 6C19 -4 4 -9 2 1C1 5 5 7 8 5" fill="none" stroke="#482950" stroke-width="7"/>
  <path d="M7 8C7 13 17 13 18 6C19 -4 4 -9 2 1C1 5 5 7 8 5" fill="none" stroke="url(#px94-gold)" stroke-width="4.4"/>
  <path d="M14 5C14 -4 19 -7 24 -7L23 -13L37 -3L24 8L24 2Q20 2 20 6Z" fill="url(#px94-gold)" stroke="#482950" stroke-width="2"/>
  <path d="M17 -1Q22 -6 26 -5L26 -9L33 -4" fill="none" stroke="#fff9b7" stroke-width="2"/>
</g>
<g id="px94-flower">
  <circle cy="3" r="25" fill="#682255" opacity=".55"/>
  ${angles(8, '<path d="M-4 -3Q-20 -15 -11 -23Q-6 -31 0 -26Q6 -31 11 -23Q19 -14 4 -3Z" fill="url(#px94-silk)" stroke="#9e345f" stroke-width="1.3"/>')}
  ${angles(8, '<path d="M-4 -8Q-13 -18 -7 -24Q-5 -26 0 -23Q7 -27 8 -21Q11 -16 4 -8Z" fill="url(#px94-silk)"/><path d="M0 -8Q-3 -13 -2 -18L1 -13L4 -18L3 -8" fill="#f36789"/><path d="M-7 -20Q-6 -23 -4 -23" stroke="#fff8de" stroke-width="2.5" stroke-linecap="round" fill="none"/>')}
  <circle r="12" fill="#bd4654"/><circle cy="-1" r="10.5" fill="url(#px94-gold)"/>
  ${angles(9, '<circle cy="-8.2" r="1.65" fill="#fff5a8"/>')}
  <path d="M-5 -3L-4 -4M3 -3L4 -4M0 1L1 0M-4 4V4M4 4V4" stroke="#db833d" stroke-width="2.6" stroke-linecap="round"/>
</g>
<g id="px94-bee" stroke="#392440" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-11 -3L-18 0L-11 3" fill="#392440"/>
  <g fill="url(#px94-wing)"><path d="M1 -4C-10 -2 -16 -11 -10 -15C-4 -19 3 -13 1 -4Z"/><path d="M1 4C-10 2 -16 11 -10 15C-4 19 3 13 1 4Z"/></g>
  <path d="M-9 -12Q-6 -14 -4 -11M-10 12Q-9 9 -6 9" fill="none" stroke="white"/>
  <path d="M8 -5Q8 -10 12 -11M10 -5Q16 -10 17 -7" fill="none"/>
  <circle cx="12" cy="-11" r="1" fill="#392440"/><circle cx="17" cy="-7" r="1" fill="#392440"/>
  <ellipse cx="-3" rx="10.5" ry="7.6" fill="url(#px94-gold)"/>
  <path d="M-10 -5Q-13 0 -10 5L-6 7Q-9 0 -6 -7ZM-3 -7Q-6 0 -3 7L2 6Q0 0 2 -6" fill="#523047" stroke="none"/>
  <circle cx="7" cy="0" r="7.9" fill="url(#px94-gold)"/>
  <ellipse cx="9.8" cy="-1" rx="1.65" ry="2.45" fill="#36233e" stroke="none"/>
  <circle cx="10.2" cy="-2" r=".66" fill="white" stroke="none"/>
  <ellipse cx="5.5" cy="2.5" rx="2.1" ry="1.4" fill="#fa8864" stroke="none"/>
  <path d="M9 4Q10 5 11 4M3 -5L5 -6" stroke-width="1.2" fill="none"/><path d="M3 -5L5 -6" stroke="#fff9d0"/>
</g>
<g id="px94-ball"><circle r="13" fill="url(#px94-glow)"/><circle r="5" fill="url(#px94-gold)" stroke="#fff4a6" stroke-width="1.5"/><use href="#px94-star" x="3" y="-4"/></g>
<g id="px94-splash">${angles(10, '<path d="M0 -28L1.7 -36L0 -42L-1.7 -36Z" fill="#fff5bf"/><circle cx="8" cy="-30" r="2" fill="#ffcb54"/>')}</g>
</defs>`;
