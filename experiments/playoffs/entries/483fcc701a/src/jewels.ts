export const jewels = `<defs>
  <radialGradient id="wd-aura"><stop stop-color="#fff8b6"/><stop offset=".32" stop-color="#ffbd51" stop-opacity=".64"/><stop offset="1" stop-color="#ffae5a" stop-opacity="0"/></radialGradient>
  <radialGradient id="wd-frost"><stop stop-color="#edf7ff"/><stop offset=".3" stop-color="#adbfff" stop-opacity=".74"/><stop offset="1" stop-color="#91afff" stop-opacity="0"/></radialGradient>
  <linearGradient id="wd-rose" x2=".2" y2="1"><stop stop-color="#ffe3df"/><stop offset=".46" stop-color="#fca4bd"/><stop offset=".85" stop-color="#f78ca8"/><stop offset="1" stop-color="#e46594"/></linearGradient>
  <linearGradient id="wd-lilac" x2="0" y2="1"><stop stop-color="#efe6ff"/><stop offset="1" stop-color="#9ca8fa"/></linearGradient>
  <path id="wd-star" d="M0 -16C2 -5 4 -3 13 0C4 2 2 5 0 16C-2 5 -4 2 -13 0C-4 -3 -2 -5 0 -16Z"/>
  <g id="wd-idle">
    <circle r="23" fill="url(#wd-frost)"/><use href="#wd-star" fill="#faf4ff"/>
    <circle r="1.4" cx="10" cy="-9" fill="#cee3ff"/>
  </g>
  <g id="wd-lit">
    <circle r="25" fill="url(#wd-aura)"/>
    <use href="#wd-star" transform="scale(1.17)" fill="url(#wd-gold)" stroke="#ffdb77"/>
    <use href="#wd-star" transform="scale(.65)" fill="#fffcec"/>
  </g>
  <g id="wd-needle">
    <circle r="38" fill="url(#wd-aura)"/>
    <path d="M0 -27L5 -12L13 -13L12 -5L27 0L12 5L13 13L5 12L0 27L-5 12L-13 13L-12 5L-27 0L-12 -5L-13 -13L-5 -12Z" fill="#bc692a" stroke="#ffea97" stroke-width="1.6"/>
    <path d="M0 -26L7 -7L26 0L7 7L0 26L-7 7L-26 0L-7 -7Z" fill="url(#wd-gold)"/>
    <path d="M0 -24V0L-7 -7ZM24 0H0L7 -7ZM0 24V0L7 7ZM-24 0H0L-7 7Z" fill="#fff8dc"/>
    <path d="M0 -8L7 0L0 8L-7 0Z" fill="#ee9354" stroke="#fff7d1" stroke-width="2"/>
  </g>
  <g id="wd-orbit" fill="none" stroke="#ffdb77" stroke-width="1.5">
    <ellipse rx="33" ry="20" transform="rotate(-34)" stroke-dasharray="64 8 66 26"/>
    <use href="#wd-glint" x="27" y="-19" fill="#fff4af" stroke="none"/>
  </g>
  <g id="wd-moon">
    <circle r="21" fill="#3d2858" stroke="#ec9cb5" stroke-width="1.2"/>
    <path d="M3 -17A17.3 17.3 0 1 0 17 5A14 14 0 0 1 3 -17Z" fill="url(#wd-rose)" stroke="#ffd6d6" stroke-width="1.2"/>
    <use href="#wd-glint" x="9" y="-7" transform="scale(.74)" fill="#fff3cc"/>
  </g>
  <g id="wd-bell" stroke="#ffe2db" stroke-width="1.2">
    <circle cy="-16" r="3.8" fill="none" stroke-width="2.5"/>
    <circle cy="13" r="4.9" fill="url(#wd-gold)"/>
    <path d="M-17 8C-9 2 -17 -14 0 -14S9 2 17 8Q20 15 0 14Q-20 15 -17 8Z"/>
    <path d="M-15 9Q0 11 15 9M-10 -3Q-9 -10 -4 -11" fill="none" stroke-linecap="round" stroke-width="2"/>
  </g>
  <g id="wd-lock" fill="#392950" stroke="#ffcfda" stroke-width="1.6">
    <circle r="9.7" stroke-width="1"/><path d="M-3 -1V-3A3 3 0 0 1 3 -3V-1"/>
    <rect x="-4.5" y="-1.5" width="9" height="7" rx="1.5" fill="#ffd3d9" stroke="none"/>
    <circle cy="1.6" r="1.2" stroke="none"/>
  </g>
  <g id="wd-knot" fill="none" stroke-linecap="round">
    <circle r="25" fill="#442846" stroke="#f78ca8" stroke-width="2"/>
    <path d="M-20 11C-8 -18 15 -18 15 -3C15 17 -15 14 -14 -3C-13 -14 -3 -14 3 -4C11 13 -5 21 -9 9C-13 -6 5 -15 14 0Q20 12 11 23" stroke="#ffdb77" stroke-width="3.7"/>
    <path d="M-13 1Q-11 12 -1 10M7 -13Q12 -13 14 -7" stroke="#fff4cc" stroke-width="2"/>
  </g>
 </defs>`;

export function bell(index: number, count: number) {
  const lit = index < count;
  const locked = index > count;
  return `<g>${lit ? '<circle r="29" fill="url(#wd-aura)"/>' : ''}
    <g opacity="${locked ? 0.78 : 1}">
      <use href="#wd-bell" fill="url(#wd-${lit ? 'gold' : 'rose'})"/>
      <text text-anchor="middle" y="6" fill="#57274a" font-size="16" font-weight="900">${'一二三'[index]}</text>
    </g>
    ${locked ? '<use href="#wd-lock" x="14" y="-13"/>' : lit ? '<path d="M7 -14L11 -10L18 -18" fill="none" stroke="#fff8cb" stroke-width="3" stroke-linecap="round"/>' : ''}
  </g>`;
}

export const sparks = Array.from({ length: 10 }, (_, i) => {
  const distance = 28 + (i * 7) % 23;
  const color = ['#ffdb77', '#faf4ff', '#f9a8b6'][i % 3];
  return `<g transform="rotate(${i * 36 + 11})"><g class="wd-spark" style="--reach:-${distance}px"><use href="#wd-glint" transform="scale(.52)" fill="${color}"/></g></g>`;
}).join('');
