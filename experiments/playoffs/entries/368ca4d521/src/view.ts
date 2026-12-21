import { bread, ink, logs, names, svg, tag, text } from './art';
import { moves, position, sides, type Bakery } from './core/game';
import { delivery, pastry, rack, slotX } from './oven';
import { scene } from './scene';
import { style } from './style';

type Landing = { from: string; to: string; action: string };
function landings(s: Bakery) {
  const all: Landing[] = [];
  for (const action of moves(s)) {
    if (action === 'stoke') all.push({ from: 'wood', to: 'fire', action });
    else if (action === 'swap' || action === 'shift') {
      for (const side of sides) {
        if (s.oven[side]) all.push({ from: `peel${side}`, to: `slot${1 - side}`, action });
      }
    } else all.push({ from: `tray${action[5]}`, to: action[7] === 'L' ? 'slot0' : 'slot1', action });
  }
  return all;
}

function box(x: number, y: number, w: number, h: number) {
  return `style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"`;
}

function controls(s: Bakery, links: Landing[]) {
  function source(id: string, label: string, rect: string, content: string, classes = '') {
    return links.some(link => link.from === id)
      ? `<button type="button" ${rect} class="${classes}" data-drag="${id}" aria-label="${label}">${content}</button>`
      : `<div ${rect} class="bun-prop ${classes}">${content}</div>`;
  }
  function target(id: string, label: string, rect: string) {
    const options = links.filter(link => link.to === id);
    if (!options.length) return '';
    const spans = options.map(link => `<span data-from="${link.from}" data-play="${link.action}" hidden></span>`).join('');
    return `<button type="button" ${rect} aria-label="${label}" data-drop="${id}">${spans}</button>`;
  }
  let html = '';
  for (const side of sides) {
    const id = s.queue[side];
    if (links.length && id !== undefined) {
      const goal = s.goals[id]!;
      const label = `${id + 1}号${names[goal]}`;
      html += source(`tray${side}`, label, box(30, 246 + side * 146, 154, 107), svg(154, 107,
        `${bread(goal, 0, 77, 46, 1.08)}${tag(14, 18, id)}${text(77, 93, s.char[id] ? `零火 / ${goal}火` : `${names[goal]} ${goal}火`, 17, ink)}`), s.beat ? 'bun-reload' : '');
    } else if (links.length) {
      html += `<div class="bun-prop" ${box(30, 246 + side * 146, 154, 107)}>${svg(154, 107, text(77, 60, '已取完', 17, '#8a5148'))}</div>`;
    }
    const rect = box(slotX[side], 259, 180, 170);
    const piece = s.oven[side];
    if (piece) {
      html += source(`peel${side}`, `${piece.id + 1}号${names[s.goals[piece.id]!]}，移到对侧`, rect,
        svg(180, 170, pastry(s.goals, piece)), 'bun-oven bun-settle');
    }
    // Keep hit regions as siblings. Eligible drops sit above both source buttons,
    // so the shared click handler sees only the destination on the second tap.
    html += target(`slot${side}`, side ? '右炉加两火' : '左炉加一火', rect);
  }
  return html + source('wood', '一束柴', box(647, 214, 136, 101), svg(136, 101, logs(68, 49)))
    + target('fire', '添柴，全炉同烤', box(272, 492, 300, 53));
}

export function render(s: Bakery): string {
  const links = landings(s);
  let preview = '', selectors = '';
  const rendered = new Set<string>();
  for (const { from, to, action } of links) {
    selectors += `.bun-shop:has([data-drag="${from}"][data-chosen]):has([data-drop="${to}"][data-eligible]:is(:hover,:focus-visible,[data-over])) .bun-try-${action}{opacity:1}`;
    if (rendered.has(action)) continue;
    rendered.add(action);
    preview += `<div class="bun-layer bun-try bun-try-${action}">${svg(800, 560, rack(s, position(s, action), true, action === 'swap'))}</div>`;
  }
  const { rings, art } = delivery(s);
  const refill = art ? 640 : 220;
  const flight = s.beat ? `data-flight="${refill + 140}"` : '';
  const sounds = rings ? `data-rings="${rings}"` : '';
  return `<div class="bun-shop" tabindex="-1" ${flight} ${sounds} style="--refill:${refill}ms">
    <style>${style}${selectors}</style>
    ${svg(800, 560, scene(s))}
    <div class="bun-layer bun-current ${s.beat ? 'bun-after' : ''}">${svg(800, 560, rack(s, s.oven, false))}</div>
    ${s.beat ? `<div class="bun-layer bun-endbeat">${svg(800, 560, rack(s, s.last, true))}</div>` : ''}
    ${preview}${controls(s, links)}<div class="bun-layer bun-air">${art}</div>
  </div>`;
}
