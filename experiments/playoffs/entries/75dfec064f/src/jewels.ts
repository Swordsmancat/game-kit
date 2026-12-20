const fan = 'M-8 25Q-15 30-19 25L-18 20Q-29 17-32 11Q-44 8-41-3Q-48-14-37-20Q-35-29-25-29Q-20-39-10-36Q0-44 10-36Q20-39 25-29Q35-29 37-20Q48-14 41-3Q44 8 32 11Q29 17 18 20L19 25Q15 30 8 25Q0 31-8 25Z'
const ribs = 'M-41-3Q-30-2-13 17M-37-20Q-25-16-9 18M-25-29Q-15-21-5 18M-10-36Q-4-19-2 18M10-36Q4-19 2 18M25-29Q15-21 5 18M37-20Q25-16 9 18M41-3Q30-2 13 17'
const lip = 'M-44 3Q-42 0-38 3Q-30 10-23 8Q-17 8-14 11Q-7 9 0 13Q7 9 14 11Q17 8 23 8Q30 10 38 3Q42 0 44 3Q43 14 35 17Q32 24 24 24Q16 33 10 30Q0 37-10 30Q-16 33-24 24Q-32 24-35 17Q-43 14-44 3Z'
const colors = [
  ['gold', '#fff6b1', '#ffda69', '#d4872a', '#fff2a8'],
  ['crest', '#d2ffec', '#68d4d0', '#548fb9', '#414482'],
  ['blue', '#7193cf', '#5372b2', '#274d85', '#0e3358'],
  ['ivory', '#ffffed', '#fff2de', '#ffbacc', '#9e7dca'],
  ['lining', '#f6cfe6', '#e698c1', '#93559b', '#563f84'],
  ['lip', '#fff5da', '#ffcca7', '#ee8b97', '#9867ab'],
  ['red', '#ffdc8c', '#ff916b', '#fc5255', '#c23151'],
  ['star', '#baffff', '#58ddff', '#3798ff', '#7155ef'],
  ['bell', '#ffe9ff', '#f2b8ff', '#c286fc', '#925eee'],
] as const

const gleams = Array.from({ length: 7 }, (_, i) =>
  `<g transform="rotate(${(i - 3) * 17} 0 20)"><path d="M0 -${32 - Math.abs(i - 3) * 2}q-5 3 0 32q-1-24 2-30Z"/><circle cy="-19" r="1.1"/></g>`,
).join('')

const arm = 'M-5-2Q-4-7-2-14Q0-19 2-14Q4-7 5-2Z'
const coral = 'M-2 14Q2 6-2-1L-3-12M-2 2L-11-3L-12-9M-8-2L-8-7M0 8Q5 2 12 0L14-6M6 2L6-8L10-13M6-5L3-8M-1 10L-10 6L-13 2'
const tendrils = 'M-10 2C-14 6-5 8-10 12M-4 2C-8 9 2 8-3 15M2 2C7 5 0 10 5 13M9 2C6 6 15 7 10 11'

export const jewels = `
${colors.map(([name, ...stops]) => `<linearGradient id="u75-${name}" x2="0" y2="1">
  ${stops.map((c, i) => `<stop offset="${i / 3}" stop-color="${c}"/>`).join('')}
</linearGradient>`).join('')}
<radialGradient id="u75-lustre" cx="35%" cy="27%" r="74%">
  <stop stop-color="#fff"/><stop offset=".38" stop-color="#fff9ec"/>
  <stop offset=".66" stop-color="#ffe0da"/><stop offset=".9" stop-color="#c1aff4"/><stop offset="1" stop-color="#86b0d2"/>
</radialGradient>
<radialGradient id="u75-halo"><stop stop-color="#fff8cf" stop-opacity=".96"/><stop offset=".48" stop-color="#befff7" stop-opacity=".56"/><stop offset="1" stop-color="#cafffb" stop-opacity="0"/></radialGradient>
<g id="u75-spark" fill="#fffde4"><path d="M0-10Q1-1 7 0Q1 1 0 10Q-1 1-7 0Q-1-1 0-10"/></g>
<g id="u75-pearl">
  <circle r="10" fill="url(#u75-lustre)" stroke="#fff2cf" stroke-width=".85"/>
  <path d="M-5 6Q-1 10 5 6" fill="none" stroke="#ffecc5" stroke-linecap="round" stroke-width="1.4"/>
  <circle cx="-3.4" cy="-4" r="3" fill="white"/><circle cx="1" cy="-6" r="1.1" fill="white"/>
</g>
<g id="u75-mark0" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="${coral}" stroke="#ab2741" stroke-width="5" transform="translate(0 1)"/>
  <path d="${coral}" stroke="url(#u75-red)" stroke-width="4.4"/>
  <path d="M-4-11L-3 0M5-7V0M-1 12L0 7M-6 7L-10 5" stroke="#ffebbb" stroke-width="1.25"/>
</g>
<g id="u75-mark1">
  ${[0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})">
    <path d="${arm}" fill="url(#u75-star)" stroke="#affbff" stroke-width=".85"/>
    <circle cy="-11" r="1.05" fill="#174cba"/><circle cy="-7" r="1.55" fill="#2463bf"/>
  </g>`).join('')}
  <circle r="6" fill="#4cb4ff"/><circle r="3.8" fill="#2482ed"/><circle r="2" fill="#fffadb"/>
</g>
<g id="u75-mark2" transform="rotate(32)" stroke-linejoin="round">
  <path d="M-1-17L4-11L6-11L9-6L12-5Q16 4 7 9Q1 12 2 17L-3 16L-5 10Q-13 6-13-1L-10-6V-9L-5-11Z" fill="url(#u75-gold)" stroke="#ffed97"/>
  <path d="M-11-3Q1-2 9-7M-9-8Q-3-7 5-11M-3 13Q-9 1 8-1Q12-2 13 1" fill="none" stroke="#b96827" stroke-width="1.6"/>
  <path d="M0 12Q-4 5 10 2Q9 6 0 12" fill="#a5443c"/>
  <path d="M-9 0L-8 4M-6 0L-6 2M-5-6H0M3 1L8 0" stroke-linecap="round" stroke="#ffffcf" stroke-width="2"/>
</g>
<g id="u75-mark3" stroke-linecap="round">
  <path d="${tendrils}" stroke="#e2a0ff" stroke-width="2.4" fill="none"/>
  <path d="M-14 0C-14-19 13-20 14 0Q13 5 8 2Q4 6 0 2Q-4 6-8 2Q-13 5-14 0Z" fill="url(#u75-bell)" stroke="#ffe1ff"/>
  <path d="M-8-5Q-6-10-1-10M-4 0Q-5-3-2-6M4 0Q5-3 2-6" fill="none" stroke="#fff0fd" stroke-width="1.8"/>
  <circle cx="8" cy="-4" r="1.4" fill="#fff1fb"/>
</g>
<g id="u75-mark4" stroke="#88f7e0" stroke-width="2.7" fill="none" stroke-linecap="round">
  <path d="M-14-4Q-11-9-4-5T12-6M-12 2Q-8-3-1 1T14 0M-11 8Q-8 4-2 7T10 7"/>
</g>
<g id="u75-shut">
  <path d="${fan}" fill="#113454" stroke="#113454" stroke-width="5" transform="translate(0 5)"/>
  <path d="${fan}" fill="url(#u75-blue)" stroke="#829ae7" stroke-width="1.7" transform="translate(0 4)"/>
  <path d="${fan}" fill="url(#u75-crest)" stroke="#1d5078" stroke-width="2.4"/>
  <path d="${fan}" fill="none" transform="scale(.96)" stroke="#d1ffdf" opacity=".7" stroke-width="1.45"/>
  <path d="${ribs}" stroke="#24779a" opacity=".8" stroke-width="2" fill="none"/>
  <g fill="#e0fff6" opacity=".64">${gleams}</g>
  <path d="M-29-2Q0-23 29-2M-26 5Q0-12 26 5" stroke="#efffeb" stroke-width="2.1" stroke-linecap="round" stroke-dasharray=".5 6" fill="none" opacity=".64"/>
  <path d="M-19 20Q0 9 19 20L17 25Q0 19-17 25Z" fill="url(#u75-crest)" stroke="#375992" stroke-width="1.5"/>
  <path d="M-7 19Q-6 13 0 10Q6 13 7 19L0 26Z" fill="#325a89" stroke="#92d5dd"/>
  <circle cy="18" r="3" fill="#92d5dd"/>
</g>
<g id="u75-back">
  <path d="${fan}" transform="translate(0 -5) scale(1.025 1.06)" fill="url(#u75-ivory)" stroke="#fff9d7" stroke-width="2.4"/>
  <path d="${ribs}" transform="translate(0 -5)" stroke="#bf7a97" stroke-width="1.45" fill="none"/>
  <g transform="translate(0 -5)" fill="#fff">${gleams}</g>
  <path d="M-41 3Q-36-8-24-7Q0-24 24-7Q36-8 41 3Q41 23 0 27Q-41 23-41 3" fill="url(#u75-lining)" stroke="#ffc8c8" stroke-width="2"/>
  <ellipse cy="10" rx="34" ry="10" fill="#562958"/>
  <circle cy="-21" r="20.5" fill="#07384e" stroke="url(#u75-gold)" stroke-width="2.5"/>
  <path d="M-16-27Q-12-38 1-38" stroke="#8be9df" fill="none" stroke-linecap="round"/>
</g>
<g id="u75-lip">
  <path d="${lip}" fill="url(#u75-lip)" stroke="#ffe7cf" stroke-width="1.8"/>
  <path d="M-36 7Q-30 14-24 10Q-18 14-12 13Q0 18 12 13Q18 14 24 10Q30 14 36 7" fill="none" stroke="#fffff5" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M-35 16L-31 13M-24 23L-20 15M-10 29L-7 18M10 29L7 18M24 23L20 15M35 16L31 13" fill="none" stroke="#b25979" stroke-width="1.3"/>
  <path d="M-30 15Q0 33 30 15" fill="none" stroke="#fffcd7" stroke-width="2" stroke-linecap="round" stroke-dasharray=".3 4"/>
</g>`
