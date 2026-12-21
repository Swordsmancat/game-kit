export function icon(id: string, x: number, y: number, size = 1) {
  return `<use href="#db41-${id}" transform="translate(${x} ${y}) scale(${size})"/>`;
}

function gradient(name: string, colors: string, diagonal = false) {
  const stops = colors.split(' ');
  return `<linearGradient id="db41-${name}" x2="${diagonal ? 1 : 0}" y2="1">${stops.map((color, index) =>
    `<stop offset="${index / (stops.length - 1)}" stop-color="#${color}"/>`).join('')}</linearGradient>`;
}

function jewel(id: string, palette: string[]) {
  const [rim, light, top, left, middle, dark, bottom] = palette;
  return `<g id="db41-${id}">
    <path d="M-26-5 -15-19H15L26-5 0 22Z" fill="${bottom}" stroke="#081927" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-26-5 -15-19H15L26-5 0 22Z" fill="${dark}" stroke="${rim}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-25-5 -15-18H15L25-5Z" fill="${top}"/><path d="M-25-5 -15-18 -10-5Z" fill="${light}"/>
    <path d="M-15-18 -10-5 0-18 10-5 15-18Z" fill="${middle}"/>
    <path d="M-10-5 0-18 10-5Z" fill="${light}"/><path d="M-25-5H-10L0 21Z" fill="${left}"/>
    <path d="M-10-5H10L0 21Z" fill="${middle}"/><path d="M0 21 10-5 25-5Z" fill="${bottom}"/>
    <path d="M0 21 10-5 15-18M-25-5H25M0 21 -10-5 -15-18" fill="none" stroke="${rim}" stroke-opacity=".64"/>
    <path d="M-14-16H-4M-21-7 -17-12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  </g>`;
}

const goldwork = `<g id="db41-cup" stroke-linejoin="round">
  <g stroke="#471e17" stroke-width="4" fill="url(#db41-gold)">
    <path d="M-17-16C-32-21-27 2-10 2L-11-3Q-25-6-21-12L-15-10ZM17-16C32-21 27 2 10 2L11-3Q25-6 21-12L15-10Z" fill-rule="evenodd"/>
    <path d="M-16-19H16Q16 2 4 5L3 12 13 16V20H-13V16L-3 12 -4 5Q-16 1-16-19Z"/>
  </g>
  <path d="M-17-16C-32-21-27 2-10 2L-11-3Q-25-6-21-12L-15-10ZM17-16C32-21 27 2 10 2L11-3Q25-6 21-12L15-10Z" fill="url(#db41-gold)"/>
  <path d="M-16-19H16Q16 2 4 5L3 12 13 16V20H-13V16L-3 12 -4 5Q-16 1-16-19Z" fill="url(#db41-gold)"/>
  <path d="M-14-12Q0-8 14-12M-5 7H5M-11 16H11" fill="none" stroke="#b35314" stroke-width="2"/>
  <ellipse cy="-19" rx="17" ry="3.5" fill="#a84812" stroke="#fff194" stroke-width="2.2"/>
  <path d="M-11-14Q-8-1-5-1M-10 16H-3" fill="none" stroke="#fffbcc" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M0-10 4-5 0 0-4-5Z" fill="#ef5544" stroke="#fff489" stroke-width="1.4"/>
</g>
<g id="db41-crown" stroke-linejoin="round">
  <path d="M-26-14 -13-3 0-21 13-3 26-14 20 16Q0 21-20 16Z" fill="url(#db41-gold)" stroke="#552416" stroke-width="4"/>
  <path d="M-26-14 -13-3 0-21 13-3 26-14 20 16Q0 21-20 16Z" fill="url(#db41-gold)" stroke="#fff0a0" stroke-width="1.8"/>
  <path d="M-22 6Q0 12 22 6L20 14Q0 19-20 14Z" fill="#d4851c" stroke="#fff08e" stroke-width="1.5"/>
  <path d="M-17 12Q-5 15 13 13" stroke="#fffddb" stroke-width="2" fill="none"/>
  <path d="M0-12 6-3 0 6-6-3Z" fill="#ed315b" stroke="#fffdc2" stroke-width="1.6"/><path d="M0-10V-3H-4Z" fill="#ffa4aa"/>
  <g fill="#ffdd55" stroke="#fff8ba" stroke-width="1.6"><circle cy="-21" r="3"/><circle cx="-26" cy="-14" r="3"/><circle cx="26" cy="-14" r="3"/></g>
  <g fill="#07b7c5" stroke="#fff7b1"><circle cx="-16" cy="2" r="3"/><circle cx="16" cy="2" r="3"/></g>
</g>`;

const diver = `<g id="db41-diver" stroke="#061d2c" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-10-9Q-30-14-25 7L-21 14" stroke="#021722" fill="none" stroke-width="5"/>
  <path d="M-10-9Q-30-14-25 7" stroke="#90cfd0" fill="none"/>
  <rect x="-23" y="-5" width="11" height="23" rx="5" fill="#f8a235"/><path d="M-23 3H-13M-22 12H-14"/>
  <path d="M-2 10 10 19 7 26 16 31Q12 36 1 31L-3 22 -13 18Z" fill="#24878c"/>
  <path d="M-7 11 -14 26 -20 26 -27 34 -34 31 -24 19 -19 16 -13 6Z" fill="#36b6b2"/>
  <path d="M-23 18 -14 25 -23 29 -28 35 -35 31ZM0 27 8 24 18 31Q17 36 3 33Z" fill="url(#db41-gold)"/>
  <path d="M-14-1Q-20 14-12 19L2 20 9 4Z" fill="#1c818d"/><path d="M-15 13 2 17" stroke="#ffb43b" stroke-width="4"/>
  <path d="M-3 4Q2 17 16 7" stroke-width="10" fill="none"/><path d="M-3 4Q2 17 16 7" stroke="#47cdc2" stroke-width="6" fill="none"/>
  <path d="M12 5Q17-2 19 3 25 1 24 7L16 12Z" fill="#ffa62b"/>
  <ellipse cx="-2" cy="-11" rx="20" ry="19" fill="url(#db41-gold)" stroke-width="3"/>
  <path d="M-18-18Q-14-27 1-27" fill="none" stroke="#fff7b3" stroke-width="2.8"/>
  <rect x="-24" y="-17" rx="3" width="7" height="12" fill="#a56633"/>
  <ellipse cx="4" cy="-10" rx="16" ry="14.5" fill="#bf6828"/><ellipse cx="5" cy="-11" rx="13.5" ry="12" fill="url(#db41-glass)"/>
  <path d="M-5-14Q-3-20 6-20" stroke="#c7ffff" stroke-width="2.6" fill="none"/>
  <g stroke="none" fill="#fffbc8"><ellipse cx="4" cy="-9" rx="1.8" ry="3.3"/><ellipse cx="13" cy="-10" rx="1.8" ry="3.3"/></g>
  <rect x="-1" y="0" width="13" height="5" rx="2" fill="#a2bdac"/><path d="M2 2H8"/>
</g>`;

export const definitions = `<defs>
  ${gradient('sky', '67d9ed fff4b8')}${gradient('water', '4bded4 117c99 0a516f 053654 041c34')}
  ${gradient('hull', '3d3640 4f3231 2d2029 150f1c')}${gradient('beam', 'de9655 9e522f 6e3829 46272a')}
  ${gradient('brass', 'fff1a3 d69343 804123 e1a750', true)}${gradient('gold', 'af4e12 ffac28 fff5a6 ffd44c ee8812 ffe47d', true)}
  ${gradient('glass', '54eef0 096482 002138')}${gradient('cabin', '051829 0b3742 155052')}
  ${gradient('pack', '18475a 0d3545 072436 092f40')}${gradient('leather', 'c67b49 884328 492624')}
  ${gradient('aqua', 'b4ffeb 5be7d1 26bbaa')}${gradient('danger', 'ffcf8b ff7159')}
  <radialGradient id="db41-light"><stop stop-color="#fffad2" stop-opacity=".83"/><stop offset="1" stop-color="#aafff2" stop-opacity="0"/></radialGradient>
  <radialGradient id="db41-shade"><stop stop-color="#00101b" stop-opacity=".85"/><stop offset="1" stop-color="#00101b" stop-opacity="0"/></radialGradient>
  <g id="db41-spark"><path d="M0-9Q1-1 7 0 1 1 0 9-1 1-7 0-1-1 0-9" fill="#ffffd2"/></g>
  <g id="db41-bubble"><circle r="4.5" fill="#7fffee" fill-opacity=".14" stroke="#aaffff"/><path d="M-3-1Q-2-3 0-3" stroke="#fff" stroke-width="1.5" fill="none"/></g>
  <g id="db41-screw"><circle r="5" fill="#041826"/><circle cy="-1" r="3.7" fill="url(#db41-brass)"/><path d="M-2 1 2-3" stroke="#683722" stroke-width="1.5"/></g>
  <g id="db41-hammer" transform="rotate(33)" stroke="#301f22" stroke-width="2.5" stroke-linejoin="round">
    <rect x="-4" y="-8" width="8" height="29" rx="2" fill="#ef9d4a"/><path d="M-1 1V17" stroke="#ffd778" stroke-width="2"/>
    <path d="M-16-15H-9L-6-13H8L15-7 14-4 6-6H-6L-9-3H-16Z" fill="#91abba"/>
    <path d="M-14-13H-10M-6-11H6" stroke="#fff" stroke-width="2"/>
  </g>
  ${jewel('ruby', ['#ffb49e', '#ffbdc1', '#ff626d', '#ed1645', '#ff3e53', '#ac0532', '#c3063c'])}
  ${jewel('sapphire', ['#9befff', '#c4ffff', '#3bd8ff', '#096be6', '#129efe', '#142aad', '#2533c4'])}
  ${goldwork}${diver}
</defs>`;
