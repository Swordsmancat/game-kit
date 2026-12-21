import { actions, capacity, down, fresh, limit, right, rules, size, type State } from './core/game';
import { dock, origin, pitch, backdrop } from './garden';
import { sprites } from './sprites';
import { renderCourier } from './courier';

const names: Record<string, string> = { r: '红心', y: '黄星', b: '蓝水滴' };
const paint: Record<string, string> = { r: '#ff839b', y: '#ffdf68', b: '#7cd9ff' };
const beat = 90;

const style = `<style>
.pf22,.pf22 *{box-sizing:border-box}
.pf22{display:block;width:800px;height:560px;overflow:hidden;background:var(--bg,#222044);user-select:none;font-family:system-ui,sans-serif;font-weight:750;touch-action:manipulation}
.pf22-bee{cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}
.pf22-halo{opacity:0;transition:opacity .13s}
.pf22-bee:is(:hover,:focus-visible) .pf22-halo,.pf22-selected .pf22-halo{opacity:1}
.pf22-bee:focus-visible .pf22-hit{stroke:white;stroke-width:3;stroke-dasharray:5 3}
.pf22-bee:is(:hover,:focus-visible) .pf22-worker{transform:scale(1.1)}
.pf22-worker{transition:transform .14s}
.pf22-bee:active .pf22-worker{transform:scale(.92)}
.pf22-guide{animation:pf22-jump 1.3s ease-in-out infinite}
.pf22-pilot{animation:pf22-float 3s ease-in-out infinite}
.pf22-spark{animation:pf22-glitter 1.65s ease-in-out infinite alternate}
.pf22-route{animation:pf22-flow .65s linear infinite}
.pf22-target{animation:pf22-pulse .83s ease-in-out infinite alternate}
.pf22-new{animation:pf22-pop .34s var(--t) both}
.pf22-old{animation:pf22-vanish .07s var(--t) both}
.pf22-fly{animation:pf22-travel ${beat}ms linear var(--t) both}
.pf22-burst{animation:pf22-exclaim 1.4s var(--finish) both}
.pf22-word{animation:pf22-word .25s ease-out both;transform-origin:660px 445px}
.pf22-won .pf22-island,.pf22-won .pf22-plot{animation:pf22-rise 1.4s ease-in-out var(--finish) forwards}
.pf22-rainbow{animation:pf22-dawn .74s var(--finish) both}
.pf22-lost .pf22-closed{animation:pf22-no .66s var(--finish) 2}
@keyframes pf22-jump{0%,50%,100%{transform:translateY(0)}14%,36%{transform:translateY(-6px)}25%{transform:translateY(1px)}}
@keyframes pf22-float{50%{transform:translateY(-4px) rotate(2deg)}}
@keyframes pf22-glitter{to{opacity:.3}}
@keyframes pf22-pulse{to{transform:scale(1.1);opacity:.73}}
@keyframes pf22-flow{to{stroke-dashoffset:-22}}
@keyframes pf22-pop{0%{transform:scale(0) rotate(-43deg)}66%{transform:scale(1.17) rotate(9deg)}100%{transform:scale(1) rotate(0)}}
@keyframes pf22-vanish{to{opacity:0;transform:scale(.1)}}
@keyframes pf22-travel{0%{transform:translateX(var(--from));opacity:0}10%,92%{opacity:1}100%{transform:translateX(0);opacity:0}}
@keyframes pf22-exclaim{0%,100%{opacity:0;transform:scale(.55)}15%{opacity:1;transform:scale(1.07) rotate(-4deg)}28%,85%{opacity:1;transform:scale(1)}}
@keyframes pf22-word{from{opacity:.25;transform:scale(.91)}}
@keyframes pf22-rise{to{transform:translateY(-37px)}}
@keyframes pf22-dawn{from{opacity:0;transform:translateY(36px)}}
@keyframes pf22-no{0%,100%{transform:rotate(0)}25%,75%{transform:rotate(-14deg)}50%{transform:rotate(14deg)}}
@media(prefers-reduced-motion:reduce){.pf22 *{animation:none!important;transition:none!important}.pf22-old,.pf22-burst,.pf22-fly{display:none}}
</style>`;

function drawWorkers(state: State) {
  const enabled = rules.moves(state);
  return actions.map((id, bee) => {
    const row = bee < size;
    const line = bee % size;
    const axis = origin + line * pitch;
    const active = enabled.includes(id);
    const chosen = state.preview?.bee === bee;
    const guided = state.guide && bee === 0;
    const locked = !!state.preview && !state.changesLeft;
    const color = state.bees[bee]!;
    const label = `第${line + 1}${row ? '行向右' : '列向下'}，${names[color]}蜂，${chosen ? `确认派送，开${state.preview!.count}朵花` : '预览'}`;
    const attrs = active ? `class="pf22-bee${chosen ? ' pf22-selected' : ''}" data-play="${id}" role="button" tabindex="0" aria-label="${label}" aria-pressed="${chosen}"` : 'opacity=".49" aria-hidden="true"';
    return `<g transform="translate(${row ? dock : axis} ${row ? axis : dock})" ${attrs}>
      <circle cy="3" r="30" fill="#241b44" opacity=".8"/>
      <circle r="29" fill="#46356a" stroke="${chosen || guided ? '#ffdf68' : '#8e77ac'}" stroke-width="${chosen || guided ? 3 : 1.6}"/>
      <g class="pf22-halo"><circle r="38" fill="url(#pf22-glow)"/>
        <circle r="31" stroke="#ffed89" fill="none" stroke-width="3.5"/></g>
      ${active ? `<path transform="rotate(${row ? 0 : 90})" d="M30-7L39 0L30 7Z" fill="${chosen || guided ? '#ffdf68' : '#fffae6'}" stroke="#382047" stroke-width="1.5"/>` : ''}
      <g${guided ? ' class="pf22-guide"' : ''}><g class="pf22-worker">
        <g transform="rotate(${row ? 0 : 64}) translate(0 -1) scale(.92)">
          <use href="#pf22-worker"/>
          <path d="${active ? 'M7-3v2M18-3v2' : 'M5-2q2 4 5 0M16-2q2 4 5 0'}" stroke="#3e2444" stroke-width="2.85" stroke-linecap="round" fill="none"/>
        </g>
        <use href="#pf22-ball-${color}" transform="translate(${row ? '-10 13' : '-16 5'}) scale(1.08)"/>
      </g></g>
      ${active ? '<rect class="pf22-hit" x="-34" y="-34" width="68" height="68" rx="22" fill="transparent"/>' : locked ? '' : '<text x="13" y="-11" font-size="15" fill="white">Z</text>'}
    </g>`;
  }).join('');
}

function segment(vertical: boolean, edge: boolean, preview: boolean, delay: number, color: string) {
  const distance = edge ? origin - dock : pitch;
  const rotation = vertical ? 90 : 0;
  if (preview) {
    const line = `M${-distance + (edge ? 32 : 1)} 0H0`;
    return `<g transform="rotate(${rotation})" fill="none" stroke-linecap="round">
      <path d="${line}" stroke="#241d4a" stroke-width="8" opacity=".8"/>
      <path class="pf22-route" d="${line}" stroke="${paint[color]}" stroke-width="4.5" stroke-dasharray="5 6"/>
      <path d="M-41-5L-34 0L-41 5" stroke="#fff6b5" stroke-width="3.4" stroke-linejoin="round"/>
    </g>`;
  }
  return `<g transform="rotate(${rotation})"><g class="pf22-fly" style="--t:${delay}ms;--from:-${distance}px">
    <circle r="22" fill="url(#pf22-glow)"/><use href="#pf22-flight"/>
    <use href="#pf22-ball-${color}" transform="translate(-9 3) scale(.42)"/>
  </g></g>`;
}

function renderPlot(state: State) {
  const flight = state.preview ?? state.last;
  const preview = !!state.preview;
  let ground = '';
  let routes = '';
  let buds = '';
  let finish = 0;
  for (let i = 0; i < capacity; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const at = `transform="translate(${origin + x * pitch} ${origin + y * pitch})"`;
    const mask = flight?.paths[i] ?? 0;
    const color = state.flowers[i]!;
    const blossom = `<use href="#pf22-open-${color}" transform="rotate(${(i * 13) % 30 - 15})"/>`;
    const bud = `<use href="#pf22-bud-${color}"/>`;
    let arrival = 0;
    if (mask && flight) {
      const delay = (x + y - (flight.bee % size)) * beat;
      const pollen = state.bees[flight.bee]!;
      arrival = delay + beat;
      finish = Math.max(finish, arrival);
      routes += `<g ${at}>`;
      if (mask & right) routes += segment(false, x === 0, preview, delay, pollen);
      if (mask & down) routes += segment(true, y === 0, preview, delay, pollen);
      routes += '</g>';
    }
    if (mask & fresh) {
      buds += `<g ${at}>${preview ? `<g class="pf22-target">
        <circle r="37" fill="url(#pf22-glow)"/><circle r="27.5" stroke="#ffef87" stroke-width="2.7" fill="#ffe798" fill-opacity=".36"/>
        <use href="#pf22-star" x="19" y="-21"/><use href="#pf22-star" x="-22" y="16"/>
      </g>${bud}` : `<g style="--t:${arrival}ms"><g class="pf22-old">${bud}</g><g class="pf22-new">${blossom}</g></g>`}</g>`;
    } else if (state.bloomed[i]) {
      ground += `<g ${at}>${blossom}</g>`;
    } else {
      ground += `<g ${at}><g class="pf22-closed">${bud}</g></g>`;
    }
  }
  return {
    finish,
    markup: `<g class="pf22-plot" pointer-events="none">${ground}${preview ? routes + buds : buds + routes}</g>`,
  };
}

export function render(state: State): string {
  const won = state.total === capacity;
  const { markup, finish } = renderPlot(state);
  const rainbow = won ? `<g class="pf22-rainbow" fill="none" stroke-width="9" stroke-linecap="round">
    ${['#ff97ae', '#ffc076', '#fff899', '#93edaa', '#7ee0fe', '#cea0ec'].map((color, i) => `<path d="M-16 ${127 + i * 9}Q269 ${-105 + i * 9} 553 ${127 + i * 9}" stroke="${color}"/>`).join('')}
  </g>` : '';
  return `${style}<svg class="pf22${won ? ' pf22-won' : state.sent === limit ? ' pf22-lost' : ''}" width="800" height="560" viewBox="0 0 800 560" style="--finish:${finish}ms" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="让全部花苞盛开，左边蜜蜂向右，上方蜜蜂向下，同色花分出两只小蜂，异色花开后停止">
    <defs data-rings="${state.last?.count ?? 0}" data-flight="${state.last ? finish : 0}">${sprites}</defs>${backdrop}${rainbow}${markup}${won ? '' : drawWorkers(state)}${renderCourier(state)}
  </svg>`;
}
