import { column, row, total, type State } from './core/game';

export const x = (cell: number) => 160 + 80 * column(cell);
export const y = (cell: number) => 136 + 80 * row(cell);

const fir = `<path d="M0 0V-29" stroke="#102240" stroke-width="8"/><path d="M0 -103L-26 -58L-14 -61L-35 -28L-23 -33L-42 -6L-12 -12L0 -6L14 -12L40 -6L21 -32L33 -29L14 -62L25 -58Z" fill="#102240" stroke="#62e8cd" stroke-width="2"/>
  <path fill="#f1fcff" d="M0 -105L-25 -60L-7 -70L0 -65L9 -70L24 -60ZM-16 -55L-33 -30L-11 -41L-3 -37L6 -42L20 -37L-3 -49L-23 -40ZM-23 -27L-41 -7L-9 -18L-3 -13L7 -21L31 -14L8 -29L-5 -24L-28 -17Z"/>`;
const forest = [[40,239,.86],[84,306,.97],[12,353,1.35],[60,401,.9],[14,473,1.2],[92,490,.82],
  [767,215,.66],[712,230,.45],[794,456,1.05],[708,481,.64],[750,487,.87]].map(([a,b,k]) =>
  `<g transform="translate(${a} ${b})scale(${k})">${fir}</g>`).join('');
const lines = Array.from({length:6}, (_,i) => `M${200+80*i} 96v400${i < 4 ? `M120 ${176+80*i}h560` : ''}`).join('');
const glints = Array.from({length:27}, (_,i) => `<use href="#ice-star" transform="translate(${132+i*157%524} ${116+i*101%364})scale(${i%3*.15+.34})"/>`).join('');
export const shore = `<circle fill="url(#ice-glow)" cx="50" cy="91" r="69"/>
  <path fill="#ffe081" d="M61 56A33 33 0 1 0 81 111Q27 116 61 56"/>
  <path d="M0 367Q69 291 136 363L674 343Q733 293 800 341V560H0" fill="#62e8cd" opacity=".52"/>
  <path d="M0 416Q71 370 161 414H660Q715 354 800 390V560H0" fill="#f1fcff"/>
  ${forest}<rect x="109" y="91" width="582" height="421" rx="27" fill="#102240"/>
  <rect x="107" y="83" width="586" height="424" rx="29" fill="#f1fcff"/>
  <rect x="120" y="96" width="560" height="400" rx="18" fill="#62e8cd"/>
  <rect x="120" y="96" width="560" height="400" rx="18" fill="url(#ice-floe)" stroke="#102240" stroke-width="3"/>
  <path d="M147 486L330 104H397L204 486ZM218 486L415 104H433L238 486ZM464 486L615 104H661L509 486Z" fill="#f1fcff" opacity=".19"/>
  <path d="${lines}" stroke="#102240" stroke-width="2" opacity=".17"/>${glints}`;

export function windows(s: State) {
  let lights = '';
  for (let i = 0; i < total; i++) {
    const lit = i < s.home;
    const fresh = lit && i >= s.home - (s.last?.delivered ?? 0);
    const delay = `calc(var(--travel) + ${Math.max(0, i - s.home + (s.last?.delivered ?? 0)) * 70}ms)`;
    lights += `<g transform="translate(${726+43*(i%2)} ${273+47*Math.floor(i/2)})">
      <rect x="-16" y="-31" width="32" height="34" rx="9" fill="#102240" stroke="#ff8359" stroke-width="3"/>
      ${lit ? `<g class="${fresh?'is-lit':''}" style="--light:${delay}"><circle cy="-16" r="30" fill="url(#ice-glow)"/>
        <rect x="-14" y="-29" width="28" height="29" rx="6" fill="#ffe081"/>
        <use href="#ice-penguin" transform="scale(.56)"/></g>` : '<path d="M-15 -14H15M0 0V-31" stroke="#ff8359" stroke-opacity=".6" stroke-width="2"/>'}
    </g>`;
  }
  return `<path fill="#102240" d="M699 232L749 198L797 232V381H699Z"/><path fill="#ff8359" d="M699 232H797V380H699Z" opacity=".5"/>
    <path d="M697 233L748 197L798 233" stroke="#f1fcff" stroke-width="12" stroke-linejoin="round"/>
    <use href="#ice-star" x="748" y="218"/>${lights}`;
}

export function tracks(from: number, to: number, preview: boolean) {
  const space = column(from) === column(to) ? 6 : 0;
  const rise = space ? 0 : 6;
  const path = `M${x(from)+space} ${y(from)+rise}L${x(to)+space} ${y(to)+rise}M${x(from)-space} ${y(from)-rise}L${x(to)-space} ${y(to)-rise}`;
  return `<g fill="none" stroke-linecap="round" stroke-dasharray="${preview?'8 7':'3 6'}" opacity="${preview?1:.8}">
    <path d="${path}" stroke="#102240" stroke-opacity=".32" stroke-width="5"/><path d="${path}" stroke="#f1fcff" stroke-width="3"/></g>`;
}
