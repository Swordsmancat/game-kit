const colors = [
  { key: 'r', light: '#ffcfbc', mid: '#ff6889', shade: '#bb245c', deep: '#792349',
    mark: 'M0 8.4C-2 6-12 0-9-6Q-6-11 0-6Q6-11 9-6C12 0 2 6 0 8.4Z' },
  { key: 'y', light: '#fff7a7', mid: '#ffcc39', shade: '#f18423', deep: '#aa501f',
    mark: 'M0-10 3-3.6 10-3 5 2 6.5 9 0 5.5-6.5 9-5 2-10-3-3-3.6Z' },
  { key: 'b', light: '#bcf9ff', mid: '#53b9ff', shade: '#4062cf', deep: '#354491',
    mark: 'M0-11C-3-6-8-2-8 2A8 8 0 0 0 8 2C8-2 3-6 0-11Z' },
];

export const sprites = `<linearGradient id="pf22-leaf" x2=".35" y2="1">
  <stop stop-color="#bff77f"/><stop offset=".48" stop-color="#56c580"/><stop offset="1" stop-color="#167a69"/>
</linearGradient>
<radialGradient id="pf22-gold" cx=".35" cy=".26" r=".78">
  <stop stop-color="#fff58e"/><stop offset=".55" stop-color="#ffca3f"/><stop offset="1" stop-color="#ed792b"/>
</radialGradient>
<linearGradient id="pf22-wing" x2=".15" y2="1"><stop stop-color="#fffef8"/><stop offset="1" stop-color="#7eddee"/></linearGradient>
<radialGradient id="pf22-glow"><stop stop-color="#fff5a4" stop-opacity=".94"/><stop offset="1" stop-color="#ffba48" stop-opacity="0"/></radialGradient>
<path id="pf22-star" d="M0-7Q.7-.7 6 0Q.7.7 0 7Q-.7.7-6 0Q-.7-.7 0-7" fill="#fff6b0"/>
<g id="pf22-leaves" stroke-linejoin="round">
  <ellipse cy="21" rx="23" ry="6.5" fill="#071c35" opacity=".45"/>
  <path d="M0 20Q-5 6-25 8Q-21 27 0 20Q18 26 25 5Q7 5 0 20Z" fill="url(#pf22-leaf)" stroke="#135450" stroke-width="1.7"/>
  <path d="M-18 12Q-9 14 0 20Q9 12 19 10Q9 17 2 21L-1 24Z" fill="#13675b" opacity=".73"/>
</g>
${colors.map(({ key, light, mid, shade, deep, mark }) => `
<radialGradient id="pf22-color-${key}" cx=".34" cy=".25" r=".8"><stop stop-color="${light}"/><stop offset=".52" stop-color="${mid}"/><stop offset="1" stop-color="${shade}"/></radialGradient>
<linearGradient id="pf22-petal-${key}" x2="0" y2="1"><stop stop-color="${light}"/><stop offset=".36" stop-color="${mid}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
<path id="pf22-mark-${key}" d="${mark}" stroke="${deep}" fill="#fff9e7" stroke-linejoin="round" stroke-width="1.6"/>
<g id="pf22-ball-${key}">
  <circle r="12.8" fill="url(#pf22-color-${key})" stroke="#432345" stroke-width="2"/>
  <circle r="11.6" fill="none" stroke="${light}" stroke-width="1.3"/>
  <use href="#pf22-mark-${key}" transform="scale(.83)"/>
</g>
<g id="pf22-bud-${key}">
  <use href="#pf22-leaves"/>
  <path d="M-20-15Q-19-21-12-19L-9-18Q0-32 10-18Q16-21 20-17C24 2 16 17 0 18C-16 17-24 3-20-15Z" stroke="#152e48" stroke-width="2.3" fill="url(#pf22-color-${key})"/>
  <path d="M-20-15Q-10-14 2 2Q4-9 19-17C20 0 17 16 0 17C-16 16-21 2-20-15" fill="url(#pf22-color-${key})"/>
  <path d="M-20-15Q-10-14-3-5M19-16Q9-13 4-6M-8-18Q0-27 7-19" fill="none" stroke="${light}" stroke-width="2.3" stroke-linecap="round"/>
  <path d="M-18-1Q-14 13 1 13Q15 12 19-4C18 10 10 17 0 17Q-15 16-18-1" fill="${deep}" opacity=".27"/>
  <path d="M-14 13Q-6 18 0 14Q6 18 14 13L9 19Q0 25-9 19Z" fill="url(#pf22-leaf)"/>
  <ellipse cx="-14" cy="-9" rx="2.4" ry="3.6" fill="white" opacity=".82" transform="rotate(-30 -14 -9)"/>
  <use href="#pf22-mark-${key}" transform="translate(0 1) scale(1.1)"/>
</g>
<g id="pf22-floret-${key}">
  <path d="M0-2C-4-3-16-19-8-26Q-5-29 0-26Q5-29 8-26C16-19 4-3 0-2Z" fill="url(#pf22-petal-${key})" stroke="${deep}" stroke-width="1.2"/>
  <path d="M-7-23Q-10-19-5-13M-3-24L-2-24" fill="none" stroke="#fffbe0" opacity=".76" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M0-4Q-3-11-2-17L0-12L3-19Q3-10 0-4" fill="${deep}" opacity=".42"/>
</g>
<g id="pf22-open-${key}">
  <ellipse cy="7" rx="27" ry="24" fill="#072439" opacity=".45"/>
  ${Array.from({ length: 8 }, (_, i) => `<use href="#pf22-floret-${key}" transform="rotate(${i * 45})"/>`).join('')}
  <circle cy="1" r="11.5" fill="#883747" opacity=".6"/>
  <circle r="10" fill="url(#pf22-gold)" stroke="#ffec82" stroke-width="1.5"/>
  <path d="M-5-3L-5-2M5-3L5-2M-2 2Q0 5 2 2" stroke="#683142" stroke-width="2.1" fill="none" stroke-linecap="round"/>
  <circle cx="-3" cy="-6" r="1.7" fill="#fffec2"/>
</g>`).join('')}
<g id="pf22-flight">
  <path d="M-3 1C-21-3-12-19-4-10L1-1C1-16 14-10 8-3L2 1Z" fill="url(#pf22-wing)" stroke="white" stroke-width="1.7"/>
  <ellipse rx="10" ry="6.8" fill="url(#pf22-gold)" stroke="#432444" stroke-width="2"/>
  <path d="M-4-6Q-7 0-4 6M1-6Q-2 0 1 6" fill="none" stroke="#432444" stroke-width="3"/>
  <circle cx="6" cy="-1" r="1.5" fill="#342341"/>
</g>
<g id="pf22-worker" stroke="#432444" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-18-4L-29 2L-19 6Z" fill="#422445"/>
  <path d="M-7-1C-38-1-29-23-16-16C-18-33 5-30-3-4Z" fill="url(#pf22-wing)" stroke-width="2"/>
  <path d="M-15-15L-7-5M-8-22L-6-19M-20-12L-17-10" stroke="white" stroke-width="2.5"/>
  <path d="M-22 4C-23-12 5-11 9-3L6 15Q-18 22-22 4Z" fill="url(#pf22-gold)" stroke-width="2.5"/>
  <path d="M-14-5Q-20 1-14 11M-5-6Q-10 5-4 14" fill="none" stroke-width="5"/>
  <path d="M4-12Q-1-20 4-21M14-13Q17-21 22-18" fill="none" stroke-width="2.2"/>
  <circle cx="4" cy="-21" r="2.3" fill="#432444"/><circle cx="22" cy="-18" r="2.3" fill="#432444"/>
  <path d="M-2-5Q0 1 0 9L-6 15L-3 15L-2 20L4 12L5-5Z" fill="#f66356" stroke-width="1.6"/>
  <circle cx="11" cy="-1" r="13.7" fill="url(#pf22-gold)" stroke-width="2.2"/>
  <path d="M2-8Q5-12 10-12" stroke="#fff6ae" stroke-width="2.2" fill="none"/>
  <path d="M3 3H5M20 3H21" stroke="#f48454" stroke-width="3"/>
  <path d="M10 3Q13 7 16 3" stroke-width="1.7" fill="none"/>
</g>`;
