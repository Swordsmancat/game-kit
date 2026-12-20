// Reusable paintings use a local origin at the centre of the snow patch.
export const paintings = `
<defs>
  <linearGradient id="fl-sky" x2="0" y2="1">
    <stop stop-color="#234d76"/><stop offset=".35" stop-color="#6cbdce"/>
    <stop offset=".6" stop-color="#ffc6a1"/><stop offset="1" stop-color="#577596"/>
  </linearGradient>
  <linearGradient id="fl-ice" x2=".15" y2="1">
    <stop stop-color="#8fc7e1"/><stop offset=".46" stop-color="#c4e9f4"/>
    <stop offset="1" stop-color="#e8faf9"/>
  </linearGradient>
  <linearGradient id="fl-wood" x2=".12" y2="1">
    <stop stop-color="#ffb55d"/><stop offset=".8" stop-color="#bc5b37"/><stop offset="1" stop-color="#793e37"/>
  </linearGradient>
  <linearGradient id="fl-pit" x2="0" y2="1">
    <stop stop-color="#051736"/><stop offset="1" stop-color="#295681"/>
  </linearGradient>
  <linearGradient id="fl-path" x2="0" y2="1">
    <stop stop-color="#fffdef"/><stop offset="1" stop-color="#ffea99"/>
  </linearGradient>
  <radialGradient id="fl-fur" cx="38%" cy="26%" r="77%">
    <stop stop-color="#fffef0"/><stop offset=".69" stop-color="#f9ffff"/>
    <stop offset=".72" stop-color="#d2f1f5"/><stop offset=".95" stop-color="#81c8df"/>
  </radialGradient>
  <path id="fl-glint" fill="#fffef4" d="M0 -9Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9"/>
  <g id="fl-tree" stroke-linejoin="round">
    <path fill="#102942" d="M-6 3L-4 -43H5L7 3Z"/>
    <path fill="#1c4860" stroke="#153550" stroke-width="2" d="M0 -106L-25 -57L-16 -61L-36 -29L-24 -33L-44 -6Q-21 -2 -2 -11Q18 1 42 -6L23 -38L34 -32L14 -67L22 -63Z"/>
    <path fill="#4a89a1" d="M-5 -87L-21 -63L-12 -65L-31 -35L-12 -42L-36 -11L-13 -18L-8 -15L8 -31L12 -47L5 -66Z"/>
    <path fill="#96d3e7" d="M-23 -48L-43 -15Q-53 0 -35 -5L-15 -14Q-19 -4 0 -14L12 -25Q34 -9 36 -21L17 -47Z"/>
    <path fill="#f8fbef" d="M-21 -48Q-55 -7 -39 -11L-16 -23Q-14 -8 4 -27L2 -48Z"/>
    <path fill="#9fdaea" d="M-8 -79L-34 -42Q-38 -31 -29 -32L-13 -39Q-8 -29 5 -42Q11 -37 20 -38Q35 -34 29 -48L11 -79Z"/>
    <path fill="#fcfff0" d="M-11 -74Q-47 -30 -27 -39L-9 -49Q-6 -36 3 -46L13 -54L7 -75Z"/>
    <path fill="#a9e2f0" d="M-4 -106L-23 -69Q-26 -59 -11 -63L-1 -69Q12 -59 21 -65L7 -97Q3 -110 -4 -106"/>
    <path fill="#fffff5" d="M-3 -107Q-26 -69 -19 -69Q-9 -69 0 -81L9 -79L5 -102Q2 -110 -3 -107"/>
  </g>
  <g id="fl-scarf" stroke-linejoin="round" stroke-linecap="round">
    <path stroke="#a31f37" stroke-width="2" d="M-4 9L-7 21M-1 10L-3 23M3 11L1 23M7 12L5 22M18 -8L26 -10M18 -5L25 -6M18 -2L25 -2"/>
    <path fill="#ec3540" stroke="#91213b" stroke-width="2.4" d="M-9 -7Q-10 2 -12 5L-8 17L5 19Q9 9 5 0Q16 2 22 -3L21 -13Q8 -9 4 -15Z"/>
    <path fill="#ffca77" d="M-10 11L6 13L6 16L-9 14ZM15 -11L18 -12L19 -2L16 -1Z"/>
    <path fill="#ff5d46" stroke="#92233b" stroke-width="2.3" d="M-16 -13Q-7 -20 7 -14L9 -4Q6 3 -9 3Q-17 2 -16 -13Z"/>
    <path fill="#ab1833" d="M-13 -12Q-6 -16 5 -12Q-4 -8 -13 -12Z"/>
    <path stroke="#ffb16a" fill="none" stroke-width="2.2" d="M-11 -7Q-3 -5 3 -8"/>
    <use href="#fl-glint" transform="translate(-20 -15) scale(.8)"/>
  </g>
  <g id="fl-snow" stroke-linecap="round">
    <path fill="#86c7de" d="M-51 9Q-16 -8 -5 0Q15 -19 38 -5Q0 -5 -6 9Q-16 3 -51 9Z"/>
    <path fill="#f9ffff" d="M-52 6Q-43 -7 -14 -5Q9 -21 35 -10L49 0Q16 -5 6 8Q-4 3 -27 4Z"/>
    <path stroke="#fff" stroke-width="3" d="M18 10L32 8M-43 -4L-38 -6"/>
    <use href="#fl-glint" transform="translate(-21 -11) scale(.75)"/>
  </g>
  <g id="fl-powder" stroke-linejoin="round">
    <ellipse cy="17" rx="54" ry="8" fill="#5b97b7" opacity=".5"/>
    <path fill="#9dd8ef" stroke="#397da2" stroke-width="2.5" d="M-52 12Q-53 2 -42 0Q-39 -16 -21 -14Q-14 -32 4 -29Q19 -29 24 -11Q42 -14 44 1Q58 3 53 15Q41 24 24 19Q9 27 -3 21Q-18 27 -32 20Q-48 22 -52 12Z"/>
    <path fill="#fffeef" d="M-49 12Q-50 3 -39 3Q-36 -16 -18 -10Q-12 -28 3 -27Q20 -24 19 -7Q35 -14 40 4Q49 8 46 12Q33 6 25 12Q18 4 3 12Q-12 -1 -24 11Q-34 6 -49 12Z"/>
    <path fill="#d8f6f9" d="M-47 12Q-35 3 -27 10Q-15 -6 2 8Q19 -2 32 10Q41 5 47 11Q43 21 22 15Q8 21 -4 17Q-14 22 -24 16Q-43 20 -47 12Z"/>
    <use href="#fl-glint" transform="translate(-38 -19)"/>
    <use href="#fl-glint" transform="translate(27 -15) scale(.65)"/>
    <text x="-2" y="10" fill="#22678a" font-weight="1000" font-size="30" text-anchor="middle">+2</text>
  </g>
  <g id="fl-plank" stroke="#593642" stroke-width="2.6" stroke-linejoin="round">
    <path fill="url(#fl-wood)" d="M-10 20L-12 -18L-6 -25L10 -21L10 19Z"/>
    <path d="M-5 -12Q-6 -3 -3 10M6 -10L6 1M5 9L5 17" stroke="#96432d" fill="none" stroke-width="1.6"/>
    <path d="M-8 -16L-7 8" stroke="#ffca76" fill="none" stroke-width="2.6"/>
    <path d="M-12 -17Q-14 -24 -9 -26Q0 -28 9 -24L12 -18Q13 -13 8 -12Q5 -8 0 -15Q-12 -10 -12 -17Z" fill="#e6faff" stroke="#5c7791" stroke-width="1.8"/>
  </g>
  <g id="fl-wall" stroke-linejoin="round">
    <ellipse cy="20" rx="60" ry="7" fill="#5c8dac" opacity=".6"/>
    <use href="#fl-plank" transform="translate(-41 1) rotate(-7)"/>
    <use href="#fl-plank" transform="translate(-21 -4) rotate(-3)"/>
    <use href="#fl-plank" transform="translate(0 1)"/>
    <use href="#fl-plank" transform="translate(21 -2) rotate(3)"/>
    <use href="#fl-plank" transform="translate(41 1) rotate(7)"/>
    <path d="M-55 4L49 2L53 14L-53 16Z" fill="#cf6c3b" stroke="#512f36" stroke-width="2.8"/>
    <path d="M-52 6L48 4" fill="none" stroke="#ffb962" stroke-width="3"/>
    <g fill="#442b3d"><circle cx="-42" cy="10" r="3"/><circle cx="42" cy="8" r="3"/>
    <path d="M6 -13L-1 -2L5 -1L-2 8L2 10L-6 22L-3 12L-8 10L-2 2L-8 1Z"/></g>
    <path fill="#f7ffff" d="M-58 22Q-54 13 -46 16Q-38 12 -32 22M24 23Q28 15 37 19Q53 10 56 21Z"/>
  </g>
  <g id="fl-cave" stroke-linejoin="round">
    <ellipse cy="20" rx="59" ry="7" fill="#608da5" opacity=".58"/>
    <path d="M-56 17L-47 -8L-30 -23L-14 -30L16 -31L35 -23L54 7L52 21L24 22L-30 21Z" fill="#4c718c" stroke="#1e405c" stroke-width="2.8"/>
    <path d="M-54 17L-36 -3L-16 -9L-21 -22L-38 -14L-46 -7Z M20 -20L36 -17L44 0L32 -7L25 4Z" fill="#87a7b6"/>
    <path d="M-52 16L-37 -3L-33 17L-21 8L-23 21Z M33 18L31 1L46 -1L50 16Z" fill="#304764"/>
    <path d="M-26 20Q-23 -10 -4 -13Q21 -16 25 20Z" fill="url(#fl-pit)" stroke="#1c364e" stroke-width="2.6"/>
    <path d="M-45 -9Q-43 -23 -28 -26Q-18 -39 6 -34Q33 -36 39 -15L27 -13L21 0L17 -16Q7 -11 -3 -17Q-14 -12 -22 -16L-25 -3L-29 -12Z" fill="#a4deef" stroke="#325e7b" stroke-width="2"/>
    <path d="M-43 -12Q-34 -28 -24 -24Q-9 -39 14 -31Q26 -30 33 -21L23 -22Q15 -17 9 -20Q-7 -15 -16 -21Z" fill="#fcffff"/>
    <path d="M-61 22Q-54 10 -47 16Q-37 11 -31 22M29 22Q33 14 41 18Q57 12 59 22Z" fill="#fffef2"/>
  </g>
  <g id="fl-cliff" stroke-linejoin="round">
    <path fill="url(#fl-pit)" stroke="#5ba2c2" stroke-width="2" d="M-69 -1L-47 -9L-29 -24L-6 -17L16 -28L39 -18L50 -21L68 -8L51 1L41 14L25 12L11 24L-9 17L-28 24L-37 9L-53 11Z"/>
    <path fill="#5197b8" d="M-67 -2L-29 -24L-17 -21L-26 4L-34 -11L-44 4L-48 -4ZM-6 -17L17 -28L43 -17L57 -20L45 -9L31 -12L28 3L21 -13L7 -12Z"/>
    <path fill="#dbfbff" d="M-68 -2L-46 -13L-28 -28L-6 -19L16 -30L43 -20L55 -24L68 -9L47 -17L43 -13L18 -23L13 -8L9 -19L-6 -14L-21 -17L-25 -4L-29 -21L-43 -9Z"/>
    <path d="M-53 14L-38 11L-28 27L-8 20L13 27L26 15L43 18L55 3" stroke="#ebfbff" stroke-width="5" fill="none"/>
  </g>
</defs>`
