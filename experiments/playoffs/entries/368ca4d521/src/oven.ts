import { bread, cream, glint, honey, ink, mint, names, red, svg, tag, text } from './art';
import { sides, type Bakery, type Loaf, type Oven, type Side } from './core/game';

export const slotX = [234, 430] as const;
export function pastry(goals: readonly number[], piece: Loaf) {
  const goal = goals[piece.id]!;
  return tag(21, 23, piece.id) + text(90, 29, names[goal]!, 17) + bread(goal, piece.heat, 90, 69, 1.12);
}

function peel(empty: boolean, lift: boolean) {
  return `<g class="${lift ? 'bun-lift' : ''}"><ellipse fill="#311b36" cx="90" cy="89" rx="73" ry="25"/>
    <path fill="#ba6046" d="M18 74V88C18 117 162 117 162 88V74Z"/>
    <ellipse cx="90" cy="76" rx="72" ry="27" fill="#fac37d"/>
    <path stroke="#da8f5e" stroke-width="2" d="M26 76Q58 78 90 75T153 76M43 89Q83 95 135 87"/>
    <ellipse cx="90" cy="77" rx="49" ry="16" fill="#8d493e72" stroke="#bd764f" stroke-dasharray="${empty ? '5 6' : '0'}"/>
    ${empty ? `<path d="M81 76H99M90 67V85" stroke="${cream}" stroke-width="4"/>` : ''}</g>`;
}

function gauge(goal: number, old: number, heat: number) {
  const step = 144 / (goal + 1);
  let art = '';
  for (let i = 0; i <= goal; i++) {
    const future = i >= old && i < heat;
    art += `<rect x="${18 + i * step}" y="113" width="${step - 4}" height="15" rx="4" stroke-width="2" stroke="${future ? mint : i === goal ? red : '#d39074'}" ${future ? 'stroke-dasharray="3 3"' : ''} fill="${i >= heat ? ink : i === goal ? red : honey}"/>`;
  }
  return `${art}<path d="M${16 + goal * step} 109v23" stroke="${cream}"/>
    ${old < heat ? `<path d="M${16 + old * step} 110v21" stroke-width="2" stroke="${mint}"/>` : ''}`;
}

function compartment(s: Bakery, side: Side, piece: Loaf | null, trial: boolean, swap: boolean) {
  if (!piece) return `${peel(true, false)}${text(90, 30, side ? '旺火' : '温火', 18, honey)}${text(90, 151, '空炉位', 18, '#ffceaa')}`;
  const goal = s.goals[piece.id]!, heat = piece.heat + (trial ? side + 1 : 0);
  const done = heat === goal, burnt = heat > goal;
  const status = done ? '出炉' : burnt ? `超${heat - goal}火` : `欠${goal - heat}火`;
  const color = burnt ? '#ff9b89' : done ? mint : cream;
  return `${peel(false, swap || done)}${trial ? pastry(s.goals, { id: piece.id, heat }) : ''}
    ${gauge(goal, piece.heat, heat)}
    <rect x="8" y="134" width="164" height="31" rx="12" fill="${ink}" stroke="none"/>
    ${text(49, 157, `${heat} / ${goal}`, 20, color)}${text(124, 156, status, 17, color)}
    ${done ? `<path stroke="${mint}" stroke-width="5" d="M85 150l6 6 10-13M142 63l7 6 15-20"/>${glint(39, 54, 9, honey)}` : ''}
    ${burnt ? `<path stroke="${red}" d="M96 153a8 8 0 1 1-4-11l2-5 2 9-9-1"/>
      <path class="bun-smoke" d="M130 61c-24-17 33-17 14-35q-8-6-10 1t7 5" stroke="#eac5d2" stroke-width="4"/>` : ''}`;
}

export function rack(s: Bakery, oven: Oven, trial: boolean, swap = false) {
  return sides.map(side => `<g transform="translate(${slotX[side]} 259)">${compartment(s, side, oven[side], trial, swap)}</g>`).join('');
}

export function delivery(s: Bakery) {
  let rings = 0, art = '';
  for (const side of sides) {
    const piece = s.last[side];
    if (!piece) continue;
    const goal = s.goals[piece.id]!, heat = piece.heat + side + 1;
    const x = slotX[side] + 90;
    if (heat === goal) {
      rings++;
      const dx = 80 + piece.id * 96 - x;
      art += `<g transform="translate(${x} 328)"><g class="bun-fly" style="--dx:${dx}px;--mx:${dx * .5 + (side ? 24 : -24)}px">
        <path d="M-62 6Q0 41 62 6L51 22Q0 41-51 22Z" fill="${honey}"/>${bread(goal, goal, 0, -2, 1.1)}${tag(-48, -26, piece.id)}${glint(46, -20, 12)}${glint(-54, 12, 7, honey)}</g></g>`;
    } else if (heat > goal) {
      art += `<g transform="translate(${x} 328)"><g class="bun-crumble">${bread(goal, heat, 0, 0)}</g>
        <g class="bun-crumb" fill="#a75741"><path d="M-36-7L-19-9L-23 6ZM-12 1L-3-5L3 2L-1 11ZM19 4L28-9L34 4Z"/></g></g>
        <g class="bun-burn"><rect x="${x - 88}" y="261" width="176" height="31" rx="10" fill="${red}"/>${text(x, 283, `${piece.id + 1}号 +${side + 1} 超${heat - goal}火退回`, 16, ink)}</g>`;
    }
  }
  return { rings, art: art ? svg(800, 560, art) : '' };
}
