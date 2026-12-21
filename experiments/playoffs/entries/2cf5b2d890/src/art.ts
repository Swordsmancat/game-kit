function paint(name: string, colors: string[], radial = false): string {
  const type = radial ? 'radialGradient' : 'linearGradient';
  const stops = colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('');
  return `<${type} id="wr2-${name}" ${radial ? 'cx="40%" cy="22%" r="80%"' : 'x2="0" y2="1"'}>${stops}</${type}>`;
}

const paints = [
  paint('sky', ['#91e5e3', '#ffe6a2']),
  paint('sea', ['#59e5c9', '#117f95', '#0a546d', '#103954', '#061f33']),
  paint('wood', ['#45828a', '#2f5766', '#153748', '#0d2a38']),
  paint('metal', ['#fff1b3', '#cc9750', '#704536', '#cb8137']),
  paint('gold', ['#fffac1', '#ffdf55', '#ff9a26', '#ac4928']),
  paint('light', ['#edffff', '#74ffe8', '#16bfaf', '#d0fff8']),
  paint('brass', ['#fff7b8', '#ffcc46', '#e97923', '#a33920'], true),
  paint('visor', ['#52dfe5', '#13748d', '#07263b', '#040e24'], true),
  paint('jacket', ['#64ddd6', '#187b8a', '#0b435b'], true),
  paint('plate', ['#12475a', '#0e3447', '#082339']),
  paint('tank', ['#285068', '#427e89', '#122d43']),
  `<radialGradient id="wr2-halo"><stop stop-color="#58fddb" stop-opacity=".8"/><stop offset="1" stop-color="#22fdd6" stop-opacity="0"/></radialGradient>`,
  `<radialGradient id="wr2-gleam"><stop stop-color="#ffce57" stop-opacity=".8"/><stop offset="1" stop-color="#ffb138" stop-opacity="0"/></radialGradient>`,
].join('');

const loot = `
<g id="wr2-harp" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-10 -10V16M-5 -11V14M0 -13V10M5 -15V5M10 -16V0" fill="none" stroke="#fff7bf" stroke-width="1.7"/>
  <path d="M-14 -16C-2 -6 11 -26 16 -16Q12 -12 14 -4Q12 10 -14 19ZM-17 19H-5" fill="none" stroke="#5a2c22" stroke-width="8"/>
  <path d="M-14 -16C-2 -6 11 -26 16 -16Q12 -12 14 -4Q12 10 -14 19ZM-17 19H-5" fill="none" stroke="url(#wr2-gold)" stroke-width="5"/>
  <path d="M-15 -12L-14 15M-10 15Q8 7 12 -2" stroke="#fff3a9" fill="none" stroke-width="1.5"/>
  <circle cx="-14" cy="-15" r="5" fill="#fead2a" stroke="#ffed84" stroke-width="2"/>
  <circle cx="-14" cy="-15" r="2.6" fill="#fa5369"/>
</g>
<g id="wr2-crown" stroke-linejoin="round">
  <path d="M-17 12L-21 -12L-10 -3L0 -17L10 -3L21 -12L17 12Q0 17 -17 12" stroke="#693425" stroke-width="3.5" fill="url(#wr2-gold)"/>
  <path d="M-20 -10L-10 -1L0 -15L10 -1L20 -10M-17 8Q0 11 17 8" fill="none" stroke="#fff2a0" stroke-width="2.5"/>
  <path d="M-5 0L0 -7L5 0L0 7Z" fill="#e5365c" stroke="#fff4aa" stroke-width="1.6"/>
  <path d="M0 -6V0H-4Z" fill="#ffb098"/>
  <g fill="url(#wr2-brass)" stroke="#fff5a7"><circle cx="-21" cy="-12" r="3"/><circle cx="21" cy="-12" r="3"/><circle cy="-17" r="3"/></g>
  <circle cx="-12" cy="3" r="2" fill="#29aeda"/><circle cx="12" cy="3" r="2" fill="#29aeda"/>
</g>
<g id="wr2-bell" stroke-linejoin="round">
  <circle cy="-16" r="5" fill="none" stroke="#ffdd63" stroke-width="3"/>
  <path d="M-18 10Q-12 3 -12 -4C-12 -20 12 -20 12 -4Q12 3 18 10Q0 16 -18 10" fill="url(#wr2-brass)" stroke="#6e3822" stroke-width="2.5"/>
  <path d="M-17 8Q0 4 17 8M-7 -1Q-7 -8 -3 -9" fill="none" stroke="#fff7b0" stroke-width="3" stroke-linecap="round"/>
  <ellipse cy="12" rx="17" ry="4" fill="#71372c" stroke="#ffbf3f" stroke-width="3"/>
  <circle cy="15" r="5.5" stroke="#763422" stroke-width="1" fill="url(#wr2-brass)"/>
  <path d="M-12 1Q0 -2 12 1" fill="none" stroke="#a94a28" stroke-width="1.7"/>
</g>`;

const diver = `
<g id="wr2-diver" stroke="#061d31" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-15 -8C-38 -9 -37 24 -17 14" fill="none" stroke-width="5"/>
  <rect x="-24" y="-3" width="13" height="28" rx="6" fill="url(#wr2-tank)" transform="rotate(14 -20 8)"/>
  <path d="M-9 19L-17 26M6 18L10 27" fill="none" stroke-width="9"/>
  <path d="M-15 24L-28 23L-25 30L-13 30ZM8 25L19 30L15 36L6 31Z" fill="url(#wr2-gold)"/>
  <path d="M-11 5Q-19 13 -12 20Q-3 27 10 21L13 8Z" fill="url(#wr2-jacket)"/>
  <path d="M-13 16Q-2 21 11 17" fill="none" stroke="#381f24" stroke-width="5"/>
  <rect x="-3" y="16" width="7" height="5" rx="1" fill="#ffd462" stroke-width="1.4"/>
  <path d="M-15 7Q-23 3 -29 10L-38 6L-32 17Q-20 17 -15 7" fill="#ef593e"/>
  <path d="M-12 9L-19 16M13 9L22 12" fill="none" stroke-width="9"/>
  <path d="M-12 9L-19 16M13 9L22 12" fill="none" stroke="#208296" stroke-width="4"/>
  <circle cx="-19" cy="16" r="5" fill="url(#wr2-brass)"/>
  <path d="M23 11L29 6C32 8 37 4 33 0" fill="none" stroke="#c6eeed" stroke-width="3.5"/>
  <circle cx="22" cy="12" r="5" fill="url(#wr2-brass)"/>
  <path d="M-16 4Q-2 8 16 4L15 10Q0 16 -16 10Z" fill="#ff6841"/>
  <rect x="-7" y="-38" width="14" height="10" rx="4" fill="#e59234"/>
  <rect x="-28" y="-20" width="55" height="18" rx="6" fill="url(#wr2-metal)"/>
  <path d="M-22 -11A22 22 0 1 1 22 -11Q23 8 2 9Q-23 9 -22 -11" fill="url(#wr2-brass)"/>
  <path d="M-17 -20Q-12 -30 1 -30" fill="none" stroke="#fffac3" stroke-width="3"/>
  <circle cx="-20" cy="-9" r="5" fill="#8c4126" stroke="#ffdb5a" stroke-width="2"/>
  <ellipse cx="5" cy="-10" rx="17.5" ry="15.5" fill="#ffdb75" stroke="#99442a" stroke-width="1.8"/>
  <ellipse cx="5" cy="-10" rx="14.6" ry="12.2" fill="url(#wr2-visor)" stroke-width="1.8"/>
  <path d="M-5 -15Q-2 -20 5 -19" fill="none" stroke="#a5ffff" stroke-width="2.3"/>
  <path d="M2 -11V-7M12 -11V-7" stroke="#f1ffff" stroke-width="3.6"/>
  <path d="M-4 -4H-2M15 -4H16" stroke="#ff9d80" stroke-width="1.8"/>
</g>`;

export const art = `<defs>${paints}${loot}${diver}
  <path id="wr2-spark" d="M0 -9L2 -2L8 0L2 2L0 9L-2 2L-8 0L-2 -2Z" fill="#fff9b0"/>
  <path id="wr2-fish" d="M-20 0Q-7 -11 9 -3L18 -8L15 0L18 7L9 3Q-9 10 -20 0"/>
  <g id="wr2-bubble" fill="#bfffff" fill-opacity=".12" stroke="#b3fffa" stroke-width="1.2"><circle r="5"/><path d="M-3 0Q-3 -3 0 -3" fill="none"/></g>
  <g id="wr2-bolt"><circle cy="1" r="5" fill="#071e2f"/><circle r="4" fill="url(#wr2-metal)"/><path d="M-2 1L2 -1" stroke="#583828" stroke-width="1.5"/></g>
</defs>`;
