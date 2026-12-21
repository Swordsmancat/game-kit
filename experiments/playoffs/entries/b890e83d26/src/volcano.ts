export const lanes = Array.from({ length: 12 }, (_, i) => i + 1);

export function point(lane: number, radius: number): [number, number] {
  const angle = lane * Math.PI / 6;
  return [Math.round(radius * Math.sin(angle)), -Math.round(radius * Math.cos(angle))];
}

function rock(i: number): string {
  const a = 276 + (i * 43 % 32);
  const b = a + (i * 7 % 31) - 15;
  return `<g transform="rotate(${i * 12})">
    <path d="M-43 -407L-28 -${a}L6 -${b}L27 -${a + 6}L42 -407Z" fill="#21172d" stroke="#461e39" stroke-width="3"/>
    <path d="M-28 -${a}L-5 -${a + 37}L27 -${a + 6}L6 -${b}Z" fill="#563045"/>
    <path d="M-28 -${a}L6 -${b}L27 -${a + 6}L3 -${b + 7}Z" fill="#e05849"/>
    <path d="M-25 -${a + 5}L-5 -${a + 37}L-22 -${a + 33}L-34 -${a + 68}Z" fill="#372138"/>
  </g>`;
}

const embers = Array.from({ length: 29 }, (_, i) => {
  const [x, y] = point(i * 3.27, 251 + i * 11 % 78);
  return `<circle cx="${x}" cy="${y}" r="${1 + i % 3}" fill="#ffdd75" class="dk-ash" style="animation-delay:-${i * 127}ms"/>`;
}).join('');

const cracks = Array.from({ length: 20 }, (_, i) => `<g transform="rotate(${18 * i})">
  <path d="M-46 -258L-17 -253L-5 -260L25 -259L44 -267L27 -238L-16 -245Z" fill="${i % 2 ? '#47243f' : '#58273e'}"/>
  <path d="M-38 -260Q-6 -267 12 -264M25 -271L34 -274" fill="none" stroke="#ffdf72" stroke-linecap="round" stroke-width="4"/>
  <path d="M-20 -246L-17 -223L-6 -218L-3 -189L-11 -215L-22 -222Z" fill="#a54a50" opacity=".42"/>
  <ellipse cx="11" cy="-273" rx="6" ry="4" fill="#ffb455"/>
</g>`).join('');

const track = lanes.map(lane => `<g transform="rotate(${lane * 30})">
  <path d="M0 -108V-245" stroke="#ce8380" stroke-width="2.6" stroke-linecap="round" opacity=".54"/>
  ${[140, 190, 240].map((r, i) => `<g transform="translate(0 -${r})">
    <circle r="7" fill="#442337" stroke="${['#fb725c', '#efa968', '#cc91b2'][i]}" stroke-width="2"/>
    <path d="M-3 -1L0 2L3 -1" stroke="#ffd5a2" stroke-width="1.5" fill="none"/>
  </g>`).join('')}
  <path d="M-5 -256L0 -252L5 -256" fill="none" stroke="#ffd76c" stroke-width="2"/>
</g>`).join('');

export const landscape = `
<defs>
 <clipPath id="dk-bounds"><rect x="-280" y="-280" width="560" height="560"/></clipPath>
 <radialGradient id="dk-magma"><stop offset=".83" stop-color="#fa4f3e"/><stop offset=".9" stop-color="#ff7052"/><stop offset=".93" stop-color="#ffa043"/><stop offset=".96" stop-color="#ff7052"/><stop offset="1" stop-color="#cc3040"/></radialGradient>
 <radialGradient id="dk-floor"><stop offset=".28" stop-color="#371f35"/><stop offset=".49" stop-color="#6e3341"/><stop offset=".71" stop-color="#472740"/><stop offset=".9" stop-color="#35213b"/><stop offset="1" stop-color="#59263d"/></radialGradient>
 <radialGradient id="dk-pool"><stop stop-color="#ff7340"/><stop offset=".5" stop-color="#ff903b"/><stop offset="1" stop-color="#ec4750"/></radialGradient>
 <linearGradient id="dk-ray" x2="0" y2="1"><stop stop-color="#ff8038" stop-opacity=".03"/><stop offset=".72" stop-color="#ff9536" stop-opacity=".62"/><stop offset="1" stop-color="#ffe764" stop-opacity=".82"/></linearGradient>
 <linearGradient id="dk-stone" x2=".2" y2="1"><stop stop-color="#77536b"/><stop offset="1" stop-color="#392139"/></linearGradient>
</defs>
<g clip-path="url(#dk-bounds)">
 <rect x="-280" y="-280" width="560" height="560" fill="#ff7052"/>
 <circle r="289" fill="url(#dk-magma)"/>
 ${Array.from({ length: 30 }, (_, i) => rock(i)).join('')}
 <circle r="256" fill="url(#dk-floor)"/>
 ${cracks}${embers}
 <g fill="none" stroke-width="2">
  <circle r="240" stroke="#e99cc5" opacity=".25"/>
  <circle r="190" stroke="#efa968" opacity=".26"/>
  <circle r="140" stroke="#ff8462" opacity=".43"/>
  <circle r="164" stroke="#ed8791" opacity=".1" stroke-dasharray="2 8"/>
  <circle r="214" stroke="#f8a1b2" opacity=".1" stroke-dasharray="2 9"/>
 </g>
 ${track}
 <circle r="111" fill="#241830" stroke="#341c31" stroke-width="6"/>
 <circle r="100" fill="url(#dk-pool)"/>
 <circle r="72" fill="none" stroke="#ffd76c" stroke-width="6" stroke-dasharray="32 22 4 16 14 24" class="dk-swirl"/>
 <circle r="63" fill="none" stroke="#ffb643" stroke-width="2"/>
</g>`;

export function coverage(from: number, lanesHit: readonly number[]): string {
  const lane = lanesHit[0]!;
  const fan = lanesHit.length === 2;
  const direction = (lane + 12 - from) % 12 <= 2 ? 1 : -1;
  return `<g transform="rotate(${lane * 30}) scale(${direction} 1)">
    ${fan ? `<path d="M0 -112Q19 -140 58 -100L77 -120Q32 -173 -12 -140Z" fill="url(#dk-ray)" opacity=".6"/>
      <path d="M7 -116Q29 -118 47 -109" stroke="#ffe679" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M44 -116L55 -104L39 -106Z" fill="#ffe679"/>` : ''}
    <path d="M-19 -250L0 -260L19 -250L5 -110H-5Z" fill="url(#dk-ray)" opacity=".36"/>
    <path d="M-7 -115L0 -125L7 -115L0 -118Z" fill="#ffe781" stroke="#b04b30"/>
  </g>`;
}

export function jet(lane: number, fan: boolean, preview: boolean): string {
  return `<g transform="rotate(${lane * 30})">
    <g class="${preview ? 'dk-aim' : 'dk-blast'}">
      ${fan ? '<path d="M0 -108L-52 -247Q0 -275 52 -247Z" fill="url(#dk-ray)" opacity=".68"/>' : ''}
      <path d="M0 -106Q-30 -142 -22 -184L-13 -169Q-20 -220 2 -263L6 -219L17 -240Q32 -196 13 -163L23 -173Q25 -138 0 -106" fill="#ff6041" stroke="#ffae30" stroke-width="3"/>
      <path d="M0 -109Q-19 -142 -12 -161L-6 -149Q-12 -187 1 -221L6 -181L13 -201Q15 -150 0 -109" fill="#ffe060"/>
      <path d="M0 -112Q-11 -141 0 -177Q10 -142 0 -112" fill="#fffad7"/>
      <path d="M-30 -207L-33 -220L-26 -212ZM25 -175L30 -190L31 -181ZM-11 -228L-9 -247L-15 -236Z" fill="#ffcb54"/>
    </g>
  </g>`;
}
