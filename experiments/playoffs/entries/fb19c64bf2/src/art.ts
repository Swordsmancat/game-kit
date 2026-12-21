// All sprites use their contact point as the local origin. The snow and sled stay readable over the ice.
export const sprites = `<defs>
<linearGradient id="ice-night" x2="0" y2="1"><stop stop-color="#102240"/><stop offset=".5" stop-color="#62e8cd" stop-opacity=".32"/><stop offset="1" stop-color="#102240"/></linearGradient>
<linearGradient id="ice-green" x2=".45" y2="1"><stop stop-color="#62e8cd" stop-opacity="0"/><stop offset=".77" stop-color="#62e8cd" stop-opacity=".45"/><stop offset="1" stop-color="#62e8cd" stop-opacity=".9"/></linearGradient>
<linearGradient id="ice-floe" x2=".35" y2="1"><stop stop-color="#f1fcff" stop-opacity=".75"/><stop offset=".65" stop-color="#f1fcff" stop-opacity=".38"/><stop offset="1" stop-color="#62e8cd" stop-opacity=".55"/></linearGradient>
<linearGradient id="ice-coat" x2="0" y2="1"><stop stop-color="#102240" stop-opacity=".8"/><stop offset="1" stop-color="#102240"/></linearGradient>
<radialGradient id="ice-glow"><stop stop-color="#ffe081" stop-opacity=".86"/><stop offset="1" stop-color="#ffe081" stop-opacity="0"/></radialGradient>
<g id="ice-star" fill="#f1fcff"><path d="M0 -7Q0 0 6 0Q0 0 0 7Q0 0 -6 0Q0 0 0 -7"/></g>
<g id="ice-penguin" stroke="#102240" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4">
  <path fill="#ffe081" d="M-15 1Q-21 -6 -9 -9L0 -7L9 -9Q21 -6 15 1L4 1L0 -1L-4 1Z"/>
  <path fill="#102240" d="M-13 -20Q-27 -30 -25 -21Q-24 -13 -14 -10M13 -20Q27 -30 25 -21Q24 -13 14 -10"/>
  <path fill="url(#ice-coat)" d="M-16 -24C-18 -44 14 -49 17 -26L16 -12C14 0 -13 0 -15 -12Z"/>
  <path fill="#f1fcff" stroke="none" d="M0 -28C-9 -41 -20 -22 -9 -18C-19 -3 16 0 10 -18C21 -22 9 -41 0 -28"/>
  <path fill="#ff8359" d="M-12 -16Q-19 -14 -22 -7L-15 -5L-10 -13M-14 -21Q0 -16 14 -21L15 -16Q1 -11 -15 -16Z"/>
  <path d="M-7 -26v1M7 -26v1" stroke-width="3.8"/><path d="M-4 -24L0 -26L4 -24L0 -21Z" stroke-width="1.1" fill="#ffe081"/>
  <path d="M-10 -22h2M8 -22h2" stroke="#ff8359" stroke-width="2"/>
  <path d="M-3 -39l-4 -5m5 4 5 -5" stroke-width="3"/>
</g>
<g id="ice-cabin" stroke="#102240" stroke-width="3" stroke-linejoin="round">
  <circle r="50" cy="-18" fill="url(#ice-glow)" stroke="none"/>
  <path fill="#ff8359" d="M9 -28V-49H18V-24M-23 -25H23V0H-23Z"/>
  <path fill="#ff8359" d="M-22 -28L0 -45L22 -28V-14H-22Z"/>
  <path fill="#f1fcff" d="M-30 -25L-5 -48Q0 -52 7 -47L30 -26Q28 -15 16 -23L0 -36L-12 -25Q-16 -16 -23 -21Q-32 -17 -30 -25Z"/>
  <path fill="#ffe081" d="M-9 0V-14A9 9 0 0 1 9 -14V0M-20 -15H-14V-8H-20ZM14 -15H20V-8H14Z"/>
  <path fill="#f1fcff" stroke="none" d="M-6 0V-12Q0 -21 6 -12V0Z"/>
  <path d="M21 -23H32V-17" fill="none"/><rect x="27" y="-18" width="10" height="14" rx="3" fill="#ffe081"/>
  <path stroke="#f1fcff" stroke-width="5" stroke-linecap="round" d="M-26 0H-12M12 0H26"/>
  <use href="#ice-star" y="-30" stroke="none"/>
</g>
<g id="ice-rock" stroke="#102240" stroke-width="2.6" stroke-linejoin="round">
  <path fill="#102240" d="M-29 -6L-22 -29L-8 -38L18 -35L28 -9L17 0H-12Z"/>
  <path fill="#62e8cd" fill-opacity=".32" d="M-14 -26L11 -26L6 0H-12Z"/><path fill="#62e8cd" d="M10 -26L19 -30L28 -9L17 0H6Z"/>
  <path fill="#f1fcff" d="M-28 -21Q-29 -37 -8 -41Q15 -44 22 -34L26 -23Q21 -18 14 -22Q7 -17 4 -21Q-11 -14 -15 -21Q-19 -15 -28 -21Z"/>
</g>
<g id="ice-driver" stroke="#102240" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
  <path fill="#ff8359" d="M-20 -18L-16 -32Q-11 -39 1 -34L13 -20L7 -10Z"/>
  <path fill="#ffe081" d="M-13 -26Q-24 -24 -29 -30Q-26 -21 -19 -20L-13 -20Z"/>
  <path fill="#f1fcff" d="M-16 -31Q-18 -46 -1 -47Q14 -47 14 -33C14 -19 -14 -15 -16 -31Z"/>
  <path fill="#ff8359" d="M-19 -38Q-17 -57 -2 -55Q11 -55 13 -41L-1 -37Z"/>
  <path fill="#ffe081" d="M-20 -40L12 -44Q17 -44 15 -37L-18 -33Q-22 -34 -20 -40Z"/>
  <circle cx="-8" cy="-55" r="5" fill="#f1fcff"/>
  <path d="M-5 -30v1m12 -2v1M0 -25q3 2 5 -1"/>
  <path d="M-22 -20L-19 -6H19L26 -21Q19 -23 16 -18Z" fill="#ff8359"/>
  <path d="M-17 -10L18 -10L23 -19" fill="none" stroke="#ffe081"/>
  <path d="M-14 -5v5M12 -5v5M-23 0H15Q28 0 29 -9" fill="none" stroke-width="4"/>
  <path d="M-22 0H15Q27 0 29 -9" fill="none" stroke="#f1fcff" stroke-width="1.3"/>
</g>
</defs>`;

const dust = Array.from({ length: 57 }, (_, i) => {
  const x = (i * 227) % 796, y = (i * 67) % 193;
  return i % 7 ? `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) / 4}"/>` : `<use href="#ice-star" transform="translate(${x} ${y}) scale(.7)"/>`;
}).join('');

export const north = `<rect width="800" height="560" fill="url(#ice-night)"/>
  <path fill="url(#ice-green)" d="M-40 -50H860V33C620 150 472 -7 298 74S22 92 -40 115Z"/>
  <path fill="url(#ice-green)" opacity=".6" d="M-40 -50H840V24C606 90 464 8 278 88S55 99 -40 140Z"/>
  <g fill="#f1fcff" opacity=".78">${dust}</g>
  <path fill="#102240" fill-opacity=".67" d="M0 183L89 136L175 190L359 93L513 191L651 145L732 93L800 161V560H0Z"/>
  <path fill="#f1fcff" d="M634 156L732 93L800 161L747 132L735 142L709 124ZM0 182L89 136L128 162L79 150L53 170L43 167Z"/>
  <path fill="#102240" d="M0 361Q157 443 346 460T800 294V560H0Z"/>`;
