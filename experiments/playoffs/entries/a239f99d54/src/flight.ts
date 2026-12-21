import { burns, directions, landing, slope, type Crow, type Direction, type State, type Trace } from './core/game';
import { cream, gold, ink, lava } from './art';

function line(col: number, d: Direction) {
  const levels = d === 'up' ? 8 : d === 'left' ? col - 1 : 7 - col;
  const length = levels || .55;
  return { levels, path: `M${col * 100} 404l${slope[d] * 100 * length} ${-42 * length}` };
}
export function arrow(d: Direction, x: number, y: number, size: number, color: string) {
  return `<path transform="translate(${x} ${y}) rotate(${slope[d]*55}) scale(${size})" fill="${color}" stroke="${ink}" stroke-width="1.6" d="M0 -13L-12 0H-5V12H5V0H12Z"/>`;
}
function paws(x: number, y: number, scale: number, fill: string) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${fill}"><use href="#dr-print" x="-8"/><use href="#dr-print" x="8"/></g>`;
}
export function guides(s: State) {
  return directions.map(d => {
    const {path, levels} = line(s.dragon, d);
    return `<path class="ray ${d}" d="${path}" stroke="${ink}" stroke-width="2.6"/>${levels ? `<circle cx="${100*(s.dragon+slope[d])}" cy="362" r="19" stroke="${ink}" stroke-width="2" fill="none" opacity=".68"/>` : ''}`;
  }).join('');
}
export function preview(s: State) {
  return directions.map(d => {
    const to = landing(s.dragon,d);
    const x = to * 100 + (to === s.dragon ? -42 : 0);
    return `<g class="press ${d}"><ellipse cx="${x}" cy="393" rx="19" ry="11" fill="${ink}"/>${paws(x,394,1.15,gold)}${s.crows.filter(c => c.height === 1 && !burns(s.dragon,d,c)).map(c => `<path transform="translate(${c.col*100} 449)" d="M-5 -13L-13 7M3 -13L-5 11M11 -11L4 8" stroke="${lava}" stroke-width="4"/>`).join('')}</g>`;
  }).join('');
}
export function track(t: Trace, old: boolean) {
  const x = 100*t.from - 31, end = 100*t.to - 31, y = old ? 409 : 420;
  return `<g opacity="${old ? .48 : 1}">${paws(x,y,.7,gold)}${arrow(t.aim,x+16,y,.43,gold)}${x === end ? '' : `<path stroke="${gold}" stroke-width="1.8" d="M${x+(x<end?24:-12)} ${y-2}H${end+(x<end?-12:12)}M${x+(x<end?28:-16)} ${y+1}H${end+(x<end?-17:17)}"/>${paws(end,y,.67,gold)}`}</g>`;
}
export function shadows(s: State) {
  return s.crows.map(c => {
    const x = c.col*100, y = 404 - c.height*42;
    const covered = c.height === 1 || s.crows.some(b => b.col === c.col && b.height === c.height-1);
    const d = directions.find(a => burns(s.dragon,a,c));
    return `<g class="shadow ${d ?? ''}">${paws(x+(covered ? 34 : 0),y+42,.85,ink)}</g>${c.height === 1 ? `<g transform="translate(${x} 0)" stroke="${lava}" stroke-width="4" fill="none"><path d="M0 378V399"/><g class="warning"><path d="M-21 385L-12 395 -3 385M3 385L12 395 21 385M-24 432L-30 441 -24 450M24 432L30 441 24 450"/></g></g>` : ''}`;
  }).join('');
}
export function bird(c: Crow, s: State, active: boolean) {
  const x = c.col*100, y = 404-c.height*42;
  const d = active ? directions.find(a => burns(s.dragon,a,c)) : null;
  const side = c.col === 7 ? -1 : 1;
  return `<g transform="translate(${x} ${y})"><g class="fall"><g class="prey ${d ?? ''}"><use href="#dr-crow"/>${c.height === 1 ? `<path class="fresh" stroke="${lava}" stroke-width="2.6" d="M-8 12L-12 20 -7 17 -4 21M8 12L12 20 7 17 4 21" fill="none"/>` : ''}</g></g>${d ? `<g class="fresh">${arrow(d,side*29,14,.63,lava)}</g>` : ''}</g>`;
}
export function stolen(x: number) {
  return `<g transform="translate(${x} 0)"><g class="fresh"><use href="#dr-crow" y="362" opacity=".29"/><path d="M0 378V445" stroke="${lava}" stroke-width="5"/><use href="#dr-shell" y="449" stroke="${cream}" stroke-dasharray="3 4" fill="${ink}" opacity=".74"/><use href="#dr-egg" x="-23" y="436" transform="rotate(-16 -23 436)"/></g><g transform="translate(-15 405)"><g class="fall"><use href="#dr-crow" stroke="${cream}" stroke-width="1"/><path d="M-7 11L-12 19 -8 16 -5 20M6 11L2 19 6 16 9 20" stroke="${lava}" stroke-width="3" fill="none"/></g></g></g>`;
}
export function burst(t: Trace, hits: Crow[], failed: boolean) {
  const {path, levels} = line(t.from,t.aim);
  return `${failed ? `<path d="${path}" stroke="${lava}" stroke-width="4" opacity=".7"/>` : ''}
  ${[lava,gold,cream].map((color,i) => `<path class="flame" d="${path}" pathLength="1" stroke-width="${[22,13,5][i]}" stroke="${color}"/>`).join('')}
  ${hits.map(c => `<g transform="translate(${c.col*100} ${404-c.height*42})" style="--delay:${Math.round(180*c.height/levels)}ms;--jump:${c.col<4?-68:68}px"><g class="flee"><use href="#dr-crow"/></g>${[-1,0,1].map(k => `<g class="plume" style="--x:${k*46}px;--y:${k ? -13 : -35}px"><use href="#dr-feather" fill="${ink}" stroke="${gold}"/></g>`).join('')}</g>`).join('')}`;
}
