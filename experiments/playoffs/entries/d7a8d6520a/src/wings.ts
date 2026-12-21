import { boards, closed, type State } from './core/loom';
import { ice, light, night, points, rose, sun } from './sky';

// Both halves use the same brushwork. The two alternate attachments change
// the sweep of the interior veins as well as the outline at the shoulder.
function paint(upper: boolean, body: boolean) {
  const origin = body ? upper ? '400 158' : '400 371' : '232 260';
  const outline = upper
    ? `M${origin}Q${body ? '331 93' : '313 172'} 266 100C245 73 201 81 181 91C154 83 87 90 83 129Q79 155 109 176Q105 201 142 211Q143 235 180 233Q${body ? '278 258' : '192 264'} ${origin}Z`
    : `M${origin}Q${body ? '270 233' : '149 238'} 158 300Q117 308 122 346C79 370 99 429 156 422Q169 452 201 440C247 488 291 457 292 421Q${body ? '355 419' : '337 321'} ${origin}Z`;
  const tips = upper ? [[109,128],[140,117],[181,91],[234,96],[266,100],[181,230],[142,206],[109,176]] : [[157,301],[123,345],[114,378],[156,422],[201,440],[269,449],[290,417]];
  const medallions = upper
    ? [[113,130,15,-40],[143,112,8,-22],[168,105,5,-12],[123,173,7,-53],[151,198,5,-50],[226,114,6,14]]
    : [[128,377,13,52],[148,342,6,45],[172,315,5,44],[167,401,7,28],[205,420,5,14],[254,436,8,-18]];
  const border = upper ? 'M193 246Q201 215 174 207Q179 182 152 175Q167 150 146 137Q175 138 191 110Q216 132 249 116Q277 137 284 157' : 'M209 268Q207 301 183 320Q186 350 160 358Q179 367 172 381Q208 380 218 401Q241 392 262 416Q271 396 296 402';
  const vine = upper ? 'M262 127C208 155 214 190 183 177C158 166 196 138 198 160Q197 168 188 164M132 146Q154 143 155 166' : 'M275 402C230 381 246 340 209 351C184 357 212 388 220 368Q223 360 213 363M147 386Q154 365 170 366';
  const veins = tips.map(([x,y]) => `M${origin}Q${body ? 272 : 216} ${upper ? 167 : 351} ${x} ${y}`).join('');
  return `<path d="${outline}" fill="url(#mbGlass)" stroke="currentColor" stroke-width="2"/>
    <path d="${outline}" fill="currentColor" opacity=".36"/>
    <path d="${border}L${origin}Z" fill="${night}" opacity=".26"/>
    <path d="${veins}" fill="none" stroke="${light}" opacity=".58" stroke-width="1.4"/>
    <path d="${border}" stroke="${light}" stroke-width="3" fill="none" opacity=".74"/>
    <path d="${vine}" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>
    ${medallions.map(([x,y,r,a]) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${r})">
      <ellipse rx="1" ry="1.45" fill="${night}" opacity=".78"/><ellipse rx=".69" ry="1.14" fill="${light}"/><ellipse cy=".18" rx=".5" ry=".9" fill="currentColor"/>
    </g>`).join('')}`;
}

const paintings = [paint(true,false), paint(false,false), paint(true,true), paint(false,true)];

export function wings(s: State, before: number, won: boolean) {
  const board = boards[s.layout]!;
  return board.roots.map((root, w) => {
    const lit = closed(s.mask, w), changed = lit !== closed(before, w);
    const [x,y] = points[root]!;
    const anchor = `${x} ${y}`;
    const [inner, outer] = [points[6 + 2*w]!, points[7 + 2*w]!];
    const motif = paintings[w % 2 + (root < 3 ? 2 : 0)]!;
    const art = w < 2 ? motif : `<g transform="translate(800 0) scale(-1 1)">${motif}</g>`;
    const open = `<g color="${rose}">${art}</g>
      <path d="M${anchor}L${inner.join(' ')} ${outer.join(' ')}Z" fill="url(#mbSilk)" fill-opacity=".46"/>`;
    return `<g style="transform-origin:${x}px ${y}px" class="${won ? 'mb-flutter' : ''}">
      <g color="${ice}" opacity=".32">${art}</g>
      ${lit || changed ? `<g style="transform-origin:${x}px ${y}px" class="${changed ? lit ? 'mb-bloom' : 'mb-fold' : ''}">${open}</g>` : ''}
      ${changed && lit ? `<path class="mb-spread" d="M${anchor}L${inner.join(' ')}M${anchor}L${outer.join(' ')}" pathLength="2" stroke="${sun}" stroke-width="14" stroke-linecap="round" fill="none"/>` : ''}
    </g>`;
  }).join('');
}
