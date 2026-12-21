import { allowance, directions, lakes, rescued, rules, stop, type State } from './core/game.js';
import { sprites } from './art.js';
import { landscape } from './landscape.js';
import { theme } from './theme.js';

const arrows = {
  up: { name: '上', x: 631, y: 355, angle: 0 },
  right: { name: '右', x: 704, y: 412, angle: 90 },
  down: { name: '下', x: 631, y: 469, angle: 180 },
  left: { name: '左', x: 558, y: 412, angle: 270 },
};
const x = (cell: number) => Math.floor(cell / 10) * 70 - 11;
const y = (cell: number) => cell % 10 * 70;

function sled(s: State, boarding: boolean): string {
  const { camp } = lakes[s.lake]!;
  const last = s.last;
  const from = last?.from ?? s.position;
  const parked = s.position === camp;
  const dx = x(from) - x(s.position);
  const dy = y(from) - y(s.position);
  const offset = parked ? 14 : 5;
  const passengers = [0, 1].map(i => {
    const seat = i ? 10 : -10;
    if (i >= s.aboard && i >= (last?.aboard ?? 0)) return '';
    const returning = parked && last;
    const motion = returning ? 'pn-walk' : boarding && i === s.aboard - 1 ? 'pn-arrive' : '';
    return `<g transform="translate(${seat} -12)"><g class="${motion}" style="--door:${-seat}px"><use href="#pn-penguin" transform="scale(.44)"/></g></g>`;
  }).join('');
  const trail = last ? `<path class="pn-track" d="M${dx} ${dy}L0 0" stroke="#f1fcff" stroke-width="15" stroke-linecap="round" stroke-dasharray="2 9"/>` : '';
  return `<g transform="translate(${x(s.position)} ${y(s.position)})">
    ${trail}
    <g transform="translate(0 ${offset})"><g class="${last ? 'pn-glide' : ''}" style="--dx:${dx}px;--dy:${dy + (from === camp ? 14 : 5) - offset}px">
      <ellipse cy="14" rx="30" ry="8" fill="#18527b" opacity=".51"/>
      <g transform="scale(${last?.direction === 'left' ? -1 : 1} 1)"><use href="#pn-runner"/></g>
      ${passengers}
      <path d="M-18 -4Q0 -1 17 -4" fill="none" stroke="#ffac76" stroke-width="3" stroke-linecap="round"/>
      ${s.aboard === 2 ? `<g class="${boarding ? 'pn-arrive' : ''}">${[-15, 15].map(a => `<circle cx="${a}" cy="2" r="9" fill="url(#pn-glow)"/><circle cx="${a}" cy="2" r="2.8" fill="#fffbc5"/>`).join('')}</g>` : ''}
    </g></g>
    ${boarding ? `<g class="pn-hop" style="--seat:${s.aboard === 2 ? 10 : -10}px"><use href="#pn-penguin"/></g>` : ''}
  </g>`;
}

function lakeObjects(s: State, boarding: boolean, homecoming: number): string {
  const { camp, reefs, penguins } = lakes[s.lake]!;
  const last = s.last;
  const count = rescued(s);
  const residents = s.waiting.map((p, i) => {
    const horizontal = last?.direction === 'left' || last?.direction === 'right';
    const across = horizontal ? y(p) === y(s.position) : x(p) === x(s.position);
    const passed = last && last.aboard === 2 && across && (last.from - p) * (s.position - p) < 0;
    const atSled = s.position === p;
    return `<g transform="translate(${x(p)} ${y(p)})">
      <g class="${passed ? 'pn-yield' : ''}" style="--aside-x:${horizontal ? 0 : -19}px;--aside-y:${horizontal ? -21 : 0}px">
        <g transform="${atSled ? 'translate(-16 -17) scale(.6)' : 'translate(0 0)'}">
          <ellipse cy="20" rx="23" ry="7" fill="#1f6592" opacity=".4"/>
          <ellipse cy="19" rx="21" ry="5" fill="none" stroke="#ddfaff" stroke-width="2"/>
          <g class="pn-bob" style="animation-delay:-${.3 * i}s"><use href="#pn-penguin" transform="scale(${i % 2 ? -1 : 1} 1)"/></g>
        </g>
      </g>
    </g>`;
  }).join('');
  const lights = penguins.map((_, i) => {
    const u = i / (penguins.length - 1);
    return `<g transform="translate(${50 * u - 25} ${-8 + 6 * Math.sin(Math.PI * u)})">
      <circle r="2.7" fill="#3b3954"/>
      ${i < count ? `<g class="${i >= count - homecoming ? 'pn-arrive' : ''}"><circle r="7" fill="url(#pn-glow)"/><circle r="2.3" fill="#ffffbd"/></g>` : ''}
    </g>`;
  }).join('');
  return `${reefs.map(r => `<use href="#pn-reef" x="${x(r)}" y="${y(r)}"/>`).join('')}
    <g transform="translate(${x(camp)} ${y(camp) - 5})">
      <circle r="36" class="pn-beacon" fill="url(#pn-glow)"/>
      <use href="#pn-tent" transform="scale(.93)"/>
      <path d="M-25 -8Q0 4 25 -8" stroke="#7e3d3d" stroke-width="2" fill="none"/>${lights}
    </g>
    ${residents}${sled(s, boarding)}`;
}

function instruments(s: State, boarding: boolean, homecoming: number): string {
  const { name, penguins } = lakes[s.lake]!;
  const saved = rescued(s);
  const lights = penguins.map((_, i) => {
    const u = i / (penguins.length - 1);
    const lit = i < saved;
    return `<g transform="translate(${575 + 176 * u} ${191 + 40 * u * (1 - u)})">
      <path d="M0 -7V1" stroke="#183353" stroke-width="3"/>
      <circle r="6" fill="#102240" stroke="#558ca5" stroke-width="2"/>
      ${lit ? `<g class="${i >= saved - homecoming ? 'pn-arrive' : ''}"><circle r="18" fill="url(#pn-glow)"/><circle r="6" fill="#fff5ac" stroke="#ffa057" stroke-width="2"/></g>` : ''}
    </g>`;
  }).join('');
  const seats = [0, 1].map(i => `<g transform="translate(${628 + i * 70} 252)">
    <rect x="-29" y="-30" width="58" height="58" rx="18" fill="#0e2845" stroke="${i < s.aboard ? '#ff9963' : '#6096ad'}" stroke-width="2" ${i < s.aboard ? '' : 'stroke-dasharray="5 4"'}/>
    ${i < s.aboard ? `<g class="${boarding && i === s.aboard - 1 ? 'pn-arrive' : ''}"><use href="#pn-penguin" transform="scale(.89)"/></g>` : '<use href="#pn-flake" color="#427691"/>'}
    <path d="M-24 22Q0 26 24 22" stroke="#c44f46" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M-24 20Q0 24 24 20" stroke="#ff9562" stroke-width="5" fill="none" stroke-linecap="round"/>
    ${s.aboard === 2 ? `<g class="${boarding ? 'pn-arrive' : ''}"><circle cy="22" r="15" fill="url(#pn-glow)"/><circle cy="22" r="5" fill="#ffffa2" stroke="#f59e42" stroke-width="2"/></g>` : ''}
  </g>`).join('');
  const lead = !s.last ? '划动滑行，接满两只就送回灯下' : !s.waiting.length && !s.aboard ? '全员归来，营灯全亮' : !s.remaining ? '步数耗尽，极夜降临' : homecoming ? `${homecoming} 只到家，营灯亮了！` : s.aboard === 2 ? '满座啦，快送回灯下！' : !s.waiting.length ? '最后一只，送回营地！' : boarding ? '接到一只，还有一个空座' : '迎着企鹅滑，停下就能接走';
  const guide = !s.remaining || saved === penguins.length ? `本次用了 ${allowance - s.remaining} 步` : s.aboard === 2 ? '满座会滑过企鹅' : '冰礁前刹停，营地必停';
  return `<g>
    <text x="663" y="48" font-size="32" letter-spacing="3" class="pn-bold">极光雪橇</text>
    <path d="M606 73H628M698 73H720" stroke="#b9eceb" stroke-width="2" stroke-linecap="round"/>
    <text x="663" y="79" font-size="18" letter-spacing="2" class="pn-bold pn-gold">${name}</text>
    <rect x="541" y="101" width="244" height="242" rx="30" stroke="#0c233e" stroke-width="5" fill="#0e2b49"/>
    <rect x="541" y="98" width="244" height="242" rx="30" fill="#163d5b" stroke="#5793a8" stroke-width="2"/>
    <path d="M663 116V169" stroke="#47728d" stroke-width="2"/>
    <g font-size="15"><text x="604" y="125">剩余步数</text><text x="721" y="125">获救企鹅</text></g>
    <text x="604" y="167" font-size="40" class="${s.remaining <= 8 ? 'pn-warn' : 'pn-mint'}">${s.remaining}</text>
    <text x="721" y="167" font-size="37" class="pn-gold">${saved}<tspan font-size="23" fill="#b0d6e3"> / ${penguins.length}</tspan></text>
    <path d="M552 178Q663 209 774 178" fill="none" stroke="#7196a5" stroke-width="2"/>${lights}
    ${seats}
    <text x="663" y="302" font-size="15" class="pn-gold">${lead}</text>
    <text x="663" y="325" font-size="14" fill-opacity=".83">${guide}</text>
    <circle cx="663" cy="437" r="87" fill="#0f2b47" stroke="#2e5c77" stroke-width="2"/>
    <circle cx="663" cy="437" r="25" fill="#133756" stroke="#386480" stroke-width="2"/>
    <use href="#pn-flake" color="#87e5da" transform="translate(663 437) scale(1.35)"/>
  </g>`;
}

const smile = `<g class="pn-win" fill="none" stroke-linecap="round">
  <defs><path id="pn-smile" d="M142 264Q269 432 396 264M165 213Q195 160 225 213M313 213Q343 160 373 213"/></defs>
  <use href="#pn-smile" stroke="#0a7276" stroke-width="30" opacity=".36"/>
  <use href="#pn-smile" stroke="#62e8cd" stroke-width="20"/>
  <use href="#pn-smile" stroke="#efffff" stroke-width="9"/>
  <use href="#pn-glint" transform="translate(143 251) scale(2)"/><use href="#pn-glint" transform="translate(399 256) scale(2.3)"/>
</g>`;

export function render(s: State): string {
  const { last, position } = s;
  const end = rules.end(s);
  const boarding = !!last && s.aboard > last.aboard;
  const homecoming = last && s.aboard < last.aboard ? last.aboard : 0;
  const travel = last ? 170 + 30 * (Math.abs(x(last.from) - x(position)) + Math.abs(y(last.from) - y(position))) / 70 : 0;
  const lock = travel + (homecoming ? 380 : boarding ? 310 : 0);
  let preview = '';
  let buttons = '';
  for (const d of directions) {
    const { name, angle, x: left, y: top } = arrows[d];
    const target = end ? position : stop(s, d);
    const legal = target !== position;
    if (legal) {
      const path = `M${x(position)} ${y(position)}L${x(target)} ${y(target)}`;
      preview += `<g class="pn-aim pn-aim-${d}" fill="none">
        <path d="${path}" stroke="#20677a" stroke-width="9" opacity=".69"/>
        <path d="${path}" stroke="#fff9b9" stroke-width="5" stroke-linecap="round" stroke-dasharray="6 8" class="pn-trace"/>
        <circle cx="${x(target)}" cy="${y(target)}" r="30" stroke="#176777" stroke-width="8"/>
        <circle cx="${x(target)}" cy="${y(target)}" r="30" stroke="#ffe081" stroke-width="5" class="pn-beacon"/>
      </g>`;
    }
    buttons += `<button type="button" class="pn-button" style="left:${left}px;top:${top}px" aria-label="向${name}滑行" ${legal ? `data-swipe="${d}" data-play="${d}"` : 'disabled'}><svg width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true"><path d="M0 11V-11M-10 -1L0 -11L10 -1" transform="rotate(${angle})" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  }
  return `<div class="polar-night" style="--slide:${travel}ms" ${lock ? `data-flight="${lock}"` : ''} ${boarding || homecoming ? `data-rings="${homecoming || 1}"` : ''} ${end?.won ? 'data-chime="1"' : ''}>
    ${theme}
    <svg width="800" height="560" viewBox="0 0 800 560" role="img" aria-label="极光雪橇，滑过冰湖，把所有企鹅送回亮着灯的营地">
      ${sprites}${landscape}${preview}${lakeObjects(s, boarding, homecoming)}${instruments(s, boarding, homecoming)}${end?.won ? smile : ''}
    </svg>${buttons}
  </div>`;
}
