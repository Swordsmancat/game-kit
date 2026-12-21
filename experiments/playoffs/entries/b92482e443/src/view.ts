import { baskets, fullMoon, orders, recipe, rules, top, type Bread, type State } from './core/game';
import { background, baker, definitions, guest, label, pastry } from './illustration';
import { baked, forecast, moonTrack, oven, sign } from './oven';

const styles = `<style>
.mb-night {position:relative;width:800px;height:560px;isolation:isolate;overflow:hidden;background:#311b36;color:#fff2d7;font:800 18px/1.1 system-ui,'Microsoft YaHei',sans-serif;--bg:#311b36;--main:#ffc868;--hot:#fa7972;--alt:#91d9cc;--ink:#fff2d7}
.mb-night svg {display:block;width:100%;height:100%;overflow:visible;pointer-events:none}
.mb-night>svg {position:absolute;inset:0}
.mb-night button {position:absolute;display:block;border:0;padding:0;touch-action:none;background:transparent;color:inherit;border-radius:50%;outline-offset:-3px}
.mb-night button:focus-visible {outline:4px solid #fff2d7}
.mb-night .mb-source {width:94px;height:86px;top:381px;cursor:grab}
.mb-night .mb-source:active {cursor:grabbing}
.mb-night .mb-source[data-chosen] {background:radial-gradient(#ffc86880,transparent 74%);outline:3px dashed #fff2d7}
.mb-night .mb-source.mb-blocked[data-chosen] {outline-color:#fa7972}
.mb-night .mb-source[data-chosen] svg {transform:translateY(-6px);filter:drop-shadow(0 3px 2px #592738)}
.mb-night .mb-source[aria-hidden] .mb-stop {display:none}
.mb-night .mb-mouth {top:126px;left:249px;width:302px;height:189px;border-radius:55px 55px 26px 26px;cursor:default}
.mb-night .mb-mouth[data-eligible] {cursor:pointer;outline:3px dashed #fff2d7;outline-offset:-10px;box-shadow:inset 0 0 28px #ffc86880}
.mb-night .mb-mouth[data-over] {outline:5px solid #91d9cc;box-shadow:inset 0 0 40px #91d9cc80}
.mb-night .mb-preview,.mb-night:has([data-chosen]) .mb-instruction,.mb-night:has([data-chosen]) .mb-empty {display:none}
.mb-night .mb-instruction {z-index:1}
.mb-night .mb-guide {animation:mb-paw 3.2s ease-in-out infinite}
.mb-night .mb-bob {animation:mb-bob 3s ease-in-out infinite}
.mb-night .mb-glint {animation:mb-glint 2s ease-in-out infinite}
.mb-night .mb-flicker {animation:mb-flicker .85s ease-in-out infinite alternate}
.mb-night .mb-rise {transform-origin:center bottom;transform-box:fill-box;animation:mb-rise .32s ease-out both}
.mb-night .mb-leave {animation:mb-leave .55s ease-in both}
.mb-night .mb-advance {animation:mb-advance .42s cubic-bezier(.25,.72,.18,1.12) both}
.mb-night .mb-result {animation:mb-appear .22s ease-out both}
.mb-night .mb-bake-out {animation:mb-finish .42s ease-in both}
@media(hover:hover){.mb-night .mb-source:hover svg {filter:brightness(1.08) drop-shadow(0 2px 4px #ffcc73);transform:translateY(-4px)}}
@keyframes mb-paw {0%,10%{opacity:0;transform:translate(70px,423px)}20%{opacity:1;transform:translate(80px,409px)}65%,80%{transform:translate(285px,245px);opacity:1}90%,100%{transform:translate(285px,245px);opacity:0}}
@keyframes mb-bob {50%{transform:translateY(-2px)}}
@keyframes mb-glint {50%{opacity:.25}}
@keyframes mb-flicker {from{transform:scale(.97,.68)}to{transform:scale(1.03,1)}}
@keyframes mb-rise {0%{transform:scale(.6,.4);opacity:.2}75%{transform:scale(.95,1.13)}}
@keyframes mb-advance {from{transform:translateX(65px)}}
@keyframes mb-leave {0%{transform:translate(0,0)}32%{transform:translate(0,-29px)}55%{transform:translate(-10px,-18px)}100%{transform:translate(-118px,-49px)}}
@keyframes mb-appear {from{transform:translateY(15px);opacity:0}}
@keyframes mb-finish {0%{opacity:1}85%{opacity:1}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){.mb-night * {animation:none!important;transition:none!important}.mb-night .mb-leave,.mb-night .mb-guide,.mb-night .mb-bake-out {display:none}}
</style>`;

const names = ['甲', '乙', '丙', '丁'];

function queue(state: State) {
  const delivered = state.last?.delivered ?? [];
  const received = delivered.map((loaf, i) => `<g class="mb-leave" style="animation-delay:${i * .46}s">
    ${guest(state.served - delivered.length + i, 43, 77, 1.15)}
    ${pastry(loaf.bread, 43, 94, 19, 3)}
    <use href="#mb-paw" transform="translate(23 95) scale(.32)"/><use href="#mb-paw" transform="translate(63 95) scale(.32)"/>
    <use href="#mb-spark" x="18" y="57"/><use href="#mb-spark" x="66" y="43"/>
  </g>`).join('');
  const waiting = orders.slice(state.served).map((bread, i) => {
    const x = 43 + i * 65;
    const accent = i === 0 ? '#ffc868' : '#fff2d7';
    return `<g transform="translate(${x} 0)">
      <path fill="${accent}" stroke="${i === 0 ? '#fff2d7' : '#b68379'}" stroke-width="2" d="M-27 20Q-27 5-12 5H12Q27 5 27 20V35Q27 48 12 48H6L0 54-6 48H-12Q-27 48-27 35Z"/>
      ${pastry(bread, 0, 26, 20, 2)}
      ${guest(state.served + i, 0, 83)}
      ${i === 0 ? `<rect x="-32" y="103" width="64" height="23" rx="11" fill="#ffc868" stroke="#311b36" stroke-width="2"/>${label(0, 120, '队首', 15, '#311b36')}` : ''}
    </g>`;
  }).join('');
  return `<g class="${delivered.length ? 'mb-advance' : ''}">${waiting}</g>${received}`;
}

function steamer(stack: string, i: number) {
  const x = 100 + i * 200;
  const surface = !stack.length ? `<ellipse cy="439" rx="72" ry="14" fill="#562034"/>` : `
    <ellipse cy="441" rx="44" ry="11" fill="#311b36" opacity=".74"/>
    <g transform="translate(65 418)">
      <rect x="-24" y="-16" width="48" height="32" rx="15" fill="#ffc868" stroke="#311b36" stroke-width="3"/>
      ${label(0, 6, `${recipe[stack[0] as Bread].beats}拍`, 17, '#311b36')}
    </g>`;
  const stored = Array.from(stack.slice(1), (value, j) => {
    const bread = value as Bread;
    const y = 475 + j * 41;
    return `<g transform="translate(0 ${y})">
      <rect x="-34" y="-17" width="91" height="35" rx="16" fill="#6c3339" stroke="#ed9547" stroke-width="2"/>
      ${pastry(bread, -10, 0, 20, 0)}${label(32, 6, `${recipe[bread].beats}拍`, 15)}
    </g>`;
  }).join('');
  return `<g transform="translate(${x} 0)" opacity="${stack.length ? 1 : .66}">
    <ellipse cy="542" rx="93" ry="14" fill="#311b36" opacity=".7"/>
    <path d="M-86 436L-76 526C-74 553 74 553 76 526L86 436Z" fill="url(#mb-weave)" stroke="#311b36" stroke-width="4"/>
    <path d="M-78 521Q0 544 78 521V533Q0 560-78 533Z" fill="url(#mb-twine)" stroke="#622739" stroke-width="3"/>
    <path d="M-75 452L-68 520M72 452L65 521" stroke="#7f3933" stroke-width="9"/>
    <path d="M-75 452L-68 520M72 452L65 521" stroke="#ffc868" stroke-width="4"/>
    <ellipse cy="438" rx="89" ry="21" fill="url(#mb-twine)" stroke="#311b36" stroke-width="4"/>
    <ellipse cy="436" rx="81" ry="14" fill="#71333b" stroke="#ffdf91" stroke-width="3"/>
    ${surface}${stored}
    <path d="M-51 447V482" stroke="#311b36" stroke-width="4"/>
    <rect x="-68" y="470" width="34" height="43" rx="13" fill="#91d9cc" stroke="#542338" stroke-width="3"/>
    <circle cx="-51" cy="476" r="3" fill="#542338"/>
    ${label(-51, 502, names[i]!, 21, '#311b36')}
    ${!stack ? label(4, 500, '空篮', 18) : ''}
  </g>`;
}

const guide = `<svg class="mb-instruction" viewBox="0 0 800 560" aria-hidden="true">
  <path d="M87 405Q151 393 173 350T265 263" fill="none" stroke="#311b36" stroke-width="6" stroke-linecap="round" stroke-dasharray="5 10"/>
  <path d="M87 405Q151 393 173 350T265 263" fill="none" stroke="#fff2d7" stroke-width="3" stroke-linecap="round" stroke-dasharray="5 10"/>
  <path d="M247 265L269 259 260 281" stroke="#fff2d7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <g class="mb-guide"><use href="#mb-paw"/></g>
</svg>`;

function outcome(state: State, won: boolean) {
  const wrong = state.wrong;
  const delay = state.last!.delivered.length * .46;
  return `<g class="mb-result" style="animation-delay:${delay}s">
    <rect x="249" y="150" width="302" height="121" rx="24" fill="#311b36" stroke="${won ? '#ffc868' : '#fa7972'}" stroke-width="4"/>
    ${wrong ? `
      ${label(332, 178, '客人想要', 17, '#91d9cc')}${label(468, 178, '实际出炉', 17, '#fa7972')}
      ${pastry(orders[state.served]!, 332, 210, 26, 3)}${pastry(wrong.bread, 468, 210, 26, 3)}
      ${label(332, 257, recipe[orders[state.served]!].name)}${label(468, 257, recipe[wrong.bread].name)}
      <path d="M388 199l24 24m0-24l-24 24" stroke="#fa7972" stroke-width="6" stroke-linecap="round"/>` : `
      ${label(400, 203, won ? '十二份，刚刚好！' : '同拍撞炉', 23, won ? '#ffc868' : '#fa7972')}
      ${label(400, 239, won ? '满月之下，共享热面包' : '篮顶都和炉里的面包撞拍了', 17)}`}
  </g>`;
}

export function render(state: State) {
  const end = rules.end(state);
  const legal = rules.moves(state);
  const received = state.last?.delivered ?? [];
  const finalBake = state.beat === fullMoon;
  const flight = end ? 1200 + received.length * 460 : 0;
  let free = 0;
  while (state.oven.some(loaf => loaf.shelf === free)) free++;
  let controls = '', selectors = '', previews = '', artwork = '';
  const shown = new Set<Bread>();
  for (const [i, id] of baskets.entries()) {
    artwork += steamer(state.stacks[i]!, i);
    const bread = top(state, i);
    if (!bread) continue;
    const { beats, name } = recipe[bread];
    const x = 100 + i * 200;
    if (end) {
      artwork += pastry(bread, x, 420, 38);
      continue;
    }
    const due = state.beat + beats;
    const conflict = !legal.includes(id);
    const target = state.oven.find(loaf => loaf.due === due);
    if (!shown.has(bread)) {
      previews += forecast(bread, due, conflict, target?.shelf ?? free);
      shown.add(bread);
    }
    selectors += `.mb-night:has(.mb-${id}[data-chosen]) .mb-due-${due}{display:inline}`;
    controls += `<button type="button" style="left:${x - 47}px" class="mb-source mb-${id}${conflict ? ' mb-blocked' : ''}" data-drag="${id}" aria-label="${names[i]}篮，${name}，烤${beats}拍，${conflict ? '同拍撞炉' : `第${due}拍出炉`}">
      <svg viewBox="0 0 94 86" aria-hidden="true">
        ${pastry(bread, 47, 39, 38)}
        ${conflict ? `<g class="mb-stop"><circle cx="16" cy="18" r="14" fill="#fa7972" stroke="#311b36" stroke-width="3"/><path d="M11 13l10 10m-10 0l10-10" stroke="#311b36" stroke-width="4" stroke-linecap="round"/></g>` : ''}
      </svg>
    </button>`;
  }
  if (!end) controls += `<button type="button" class="mb-mouth" data-drop aria-label="送入烤炉，烤一拍">${legal.map(id => `<span data-from="${id}" data-play="${id}" hidden></span>`).join('')}</button>`;
  const finalLoaves = finalBake ? received.map((loaf, i) => `<g class="mb-bake-out" style="animation-delay:${i * .46}s">${baked(loaf, loaf.due)}</g>`).join('') : '';
  return `<div class="mb-night" data-flight="${flight}" data-rings="${received.length}"${end?.won ? ' data-chime' : ''}>
    ${styles.replace('</style>', selectors + '</style>')}
    <svg viewBox="0 0 800 560" role="img" aria-label="${state.night}，从左到右依次满足客人，第${state.beat}拍，已送${state.served}份，待送${orders.slice(state.served).join('、') || '无'}">
      ${definitions}${background}${queue(state)}${baker}${oven}
      ${!end && !state.oven.length ? `<g class="mb-empty">
        ${label(408, 175, '按队首口味出炉', 17, '#fff2d7')}
        ${label(408, 217, '每拍只出一份', 16, '#91d9cc')}
        <rect x="339" y="234" width="140" height="28" rx="14" fill="#311b36" fill-opacity=".45" stroke="#ffc868" stroke-width="2" stroke-dasharray="6 4"/>
        ${label(409, 254, '拖到这里', 16, '#ffc868')}</g>` : ''}
      ${state.oven.map(loaf => baked(loaf, state.beat)).join('')}${finalLoaves}
      ${sign(state, end ? end.won ? '满月升起' : end.title : '拖篮顶入炉 · 每次 1 拍')}${moonTrack(state)}${artwork}${previews}
      ${end ? outcome(state, end.won) : ''}
    </svg>
    ${controls}${state.beat === 0 ? guide : ''}
  </div>`;
}
