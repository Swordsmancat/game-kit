import { boards, closed, ring, type State } from './core/loom';
import { ice, light, night, points, rose, sun } from './sky';

function strand(a: number, b: number, body: (length: number) => string) {
  const [x,y] = points[a]!, [endX,endY] = points[b]!;
  const dx = endX - x, dy = endY - y;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">${body(Math.hypot(dx,dy))}</g>`;
}

function thread(length: number, reverse: boolean, motion: string) {
  const mid = length / 2;
  return `<g class="${motion}">
    <path d="M0 0H${length}" stroke="${sun}" stroke-width="12" opacity=".17"/>
    <path d="M0 0H${length}" stroke="${sun}" stroke-width="6"/>
    <path d="M0-1H${length}" stroke="${light}" stroke-width="1.3" opacity=".86"/>
    <g transform="translate(${mid} 0) scale(${reverse ? -1.35 : 1})" stroke-linejoin="round">
      <path d="M-6-5L4 0L-6 5L-3 0Z" stroke="${reverse ? rose : sun}" stroke-width="2" fill="${reverse ? light : night}"/>
      ${reverse ? `<path d="M3-6L10 0L3 6" fill="none" stroke="${rose}" stroke-width="3.5"/>` : ''}
    </g></g>`;
}

function loose(length: number, broken: boolean, near: boolean, lost: boolean) {
  const color = broken || lost ? rose : ice;
  const mid = length / 2;
  const d = broken ? `M0 0H${mid - 12}M${mid + 12} 0H${length}` : `M0 0H${length}`;
  return `<g opacity="${near || broken || lost ? 1 : .74}">
    <path d="${d}" stroke="${night}" stroke-opacity=".57" stroke-width="7"/>
    ${near || lost ? `<path d="${d}" stroke="${color}" opacity=".23" stroke-width="12"/>` : ''}
    <path d="${d}" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="8 9"/>
    ${broken ? `<path transform="translate(${mid} 0)" d="M-7 6L-1-6M1 6L7-6" stroke="${rose}" stroke-width="3.6" stroke-linecap="round"/>` : ''}
    ${lost ? `<path d="${d}" stroke="${light}" stroke-width="2" stroke-dasharray="8 9"/>` : ''}
  </g>`;
}

export function lines(s: State, won: boolean, lost: boolean) {
  const board = boards[s.layout]!, last = s.trail.length - 1;
  const here = s.trail[last]!;
  const out = board.edges.map(([a,b],i) => {
    const bit = 1 << i;
    if (s.mask & bit) return '';
    const near = a === here || b === here;
    const removed = near && (s.removed === a || s.removed === b);
    return strand(a,b, len => loose(len, !!(s.blocked & bit), near, removed && lost && !s.retreats));
  });
  for (let i = 1; i <= last; i++) {
    const fresh = i === last && s.removed === null;
    out.push(strand(s.trail[i-1]!, s.trail[i]!, len => thread(len, i > last - s.retreats, fresh ? 'mb-tighten' : '')));
  }
  if (s.removed !== null) out.push(strand(here, s.removed, len => thread(len, false, 'mb-pull')));
  if (won) {
    const course = s.trail.map(star => points[star]!.join(' ')).join('L');
    out.push(`<g><animateMotion path="M${course}" dur="3.2s" repeatCount="indefinite"/>
      <circle r="27" fill="url(#mbSun)"/><circle r="7" fill="${sun}"/><circle r="4" fill="${light}"/></g>`);
  }
  return out.join('');
}

export function preview(here: number, to: number, undo: boolean) {
  const color = undo ? ice : light;
  return strand(undo ? to : here, undo ? here : to, len => `<g class="mb-preview mb-to${to}">
    <path d="M0 0H${len}" stroke="${color}" stroke-width="13" opacity=".42"/>
    <path d="M0 0H${len}" stroke="${color}" stroke-width="5"/>
    <path d="M0 0H${len}" stroke="${undo ? night : sun}" stroke-width="3" stroke-dasharray="10 10" class="mb-trace"/>
  </g>`);
}

export function hook() {
  return `<use href="#mbHook" stroke="${night}" stroke-width="7"/><use href="#mbHook" stroke="${ice}" stroke-width="4"/>`;
}

export function stars(s: State) {
  const board = boards[s.layout]!;
  const here = s.trail[s.trail.length - 1]!, back = s.trail[s.trail.length - 2];
  return points.map(([x,y], index) => {
    const current = index === here, undo = index === back;
    const near = !!(board.between[here]![index]! & ~s.mask);
    const gold = !!(s.mask & board.incident[index]!) || index === ring;
    const core = board.roots.some((root,w) => (index === root || index === 6+w*2 || index === 7+w*2) && closed(s.mask, w));
    const color = gold ? sun : light;
    return `<g transform="translate(${x} ${y})">
      <circle cy="4" r="18" fill="${night}" opacity=".48"/>
      <circle r="${near || current || undo ? 42 : 30}" fill="url(#${gold ? 'mbSun' : 'mbIce'})"/>
      <circle r="${current ? 18 : 13}" fill="${night}"/>
      ${index === ring ? `<circle r="26" fill="none" stroke="${night}" stroke-width="8"/><circle r="26" fill="none" stroke="${sun}" stroke-width="4"/>
        <path d="M-30 0L-26-4L-22 0L-26 4ZM22 0L26-4L30 0L26 4Z" fill="${light}"/>` : ''}
      ${near ? `<circle class="mb-dotted" r="21" stroke="${light}" stroke-width="2.7" stroke-linecap="round" stroke-dasharray="4 5.42" fill="none"/>` : ''}
      ${current ? `<circle r="18.5" stroke="${light}" stroke-width="3" fill="none"/>` : ''}
      <g class="mb-point mb-star${index}">
        <use href="#mbStar" stroke="${night}" stroke-width="3.8" fill="${color}"/>
        <use href="#mbStar" fill="${color}" stroke="${color}" stroke-width="1.5"/>
        <use href="#mbStar" transform="scale(.58)" fill="${core || current ? light : gold ? sun : ice}"/>
      </g>
      ${undo ? `<g transform="translate(${x > 400 ? 20 : -20} -20)">${hook()}</g>` : ''}
    </g>`;
  }).join('');
}

export function needle(s: State) {
  const last = s.trail.length - 1;
  const [x,y] = points[s.trail[last]!]!;
  const from = s.removed ?? s.trail[last - 1];
  const [a,b] = points[from ?? ring]!;
  return `<g transform="translate(${x} ${y})">
    <g ${from === undefined ? '' : `class="mb-land" style="--dx:${a-x}px;--dy:${b-y}px"`}>
      <g transform="rotate(35)">
        <path d="M0-49L-4-11Q0 2 4-11Z" stroke="${night}" stroke-width="3" fill="${light}" stroke-linejoin="round"/>
        <path d="M0-49L-3-11Q0-1 3-11Z" stroke="${light}" stroke-width="1.6" fill="${light}"/>
        <ellipse cy="-12" rx="1.6" ry="3.7" fill="${night}"/>
        <path d="M0-12C-10-15-14-3-26-9Q-32-13-27-20" fill="none" stroke="${sun}" stroke-linecap="round" stroke-width="2"/>
      </g>
      ${from === undefined ? '' : `<circle class="mb-spark" r="17" fill="none" stroke="${light}" stroke-width="2"/>`}
    </g></g>`;
}
