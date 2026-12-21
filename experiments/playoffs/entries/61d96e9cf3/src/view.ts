import { cells, direction, goal, moveId, place, population } from './core/game';
import type { Guest, State } from './core/game';
import { sprites, names } from './animals';
import { cx, cy, forest } from './forest';

const aiming = '.th61-drop[data-eligible]:is(:hover,:focus-visible,[data-over])';
const css = `<style>
.th61,.th61 *{box-sizing:border-box}
.th61{position:relative;width:800px;height:560px;color:var(--ink);font:700 18px/1.3 system-ui,sans-serif;isolation:isolate}
.th61 svg{display:block;position:absolute;inset:0;pointer-events:none;overflow:visible}
.th61 text{fill:var(--ink);paint-order:stroke;stroke-linejoin:round}
.th61 button{position:absolute;padding:0;margin:0;appearance:none;overflow:visible;color:inherit;outline:none;background:none;border:0;border-radius:0;font:inherit;touch-action:none;user-select:none}
.th61 .th61-drop{width:128px;height:128px}
.th61 .th61-drop:after{content:'';position:absolute;inset:5px 4px 3px;border:3px dashed transparent;border-radius:50%;pointer-events:none;transition:background .14s,border-color .14s}
.th61 .th61-drop[data-eligible]{cursor:pointer}
.th61 .th61-drop[data-eligible]:after,.th61 .th61-drop:focus-visible:after{border-color:var(--main);background:#91df9411;box-shadow:inset 0 0 16px #b4fa8955,0 0 8px #183623}
.th61 ${aiming}:after{border:4px solid #ffe380;background:none;box-shadow:0 0 12px #ffd575,inset 0 0 9px #ffcc6a}
.th61 .th61-preview{display:none;z-index:2}
.th61 ${aiming} .th61-preview{display:block}
.th61 .th61-drop[data-over]{z-index:3}
.th61:has(${aiming}) .th61-now{visibility:hidden}
.th61:has([data-over]) .th61-drop:not([data-over]) .th61-preview{display:none}
.th61 .th61-guest{left:573px;top:77px;width:204px;height:167px;cursor:grab;border-radius:48% 48% 18% 18%}
.th61 .th61-guest:active{cursor:grabbing}
.th61 .th61-guest:focus-visible,.th61 .th61-guest[data-chosen]{outline:3px solid #ffdf80;outline-offset:-1px;box-shadow:0 0 20px #ffa75d96,inset 0 0 35px #ffce7066}
.th61 .th61-guest[data-chosen] .th61-visitor,.th61 .th61-guest:hover .th61-visitor{transform:translateY(-5px);filter:drop-shadow(0 1px 4px #ffdb91)}
.th61 .th61-visitor{transition:transform .18s}
.th61 .th61-pulse{animation:th61-pulse 1.8s ease-in-out infinite alternate}
.th61 .th61-rest{animation:th61-rest 2.4s ease-in-out infinite alternate}
.th61 .th61-shiver{animation:th61-shiver 3.6s ease-in-out infinite}
.th61 .th61-woke{animation:th61-shiver .8s ease-out 2}
.th61 .th61-land{animation:th61-land .4s cubic-bezier(.2,.9,.4,1.3)}
.th61 .th61-tuck{animation:th61-tuck .48s ease-out;transform-box:fill-box;transform-origin:center}
.th61 .th61-rising{animation:th61-rising .9s ease-out both}
.th61 .th61-swing{animation:th61-swing .34s ease-out;transform-origin:0 0}
@keyframes th61-rest{to{transform:translateY(2px)}}
@keyframes th61-shiver{0%,20%,100%{transform:translateX(0)}4%,12%{transform:translateX(1.8px)}8%,16%{transform:translateX(-1.8px)}}
@keyframes th61-pulse{from{opacity:.55}to{opacity:1}}
@keyframes th61-land{from{opacity:.4;transform:translateY(-14px)}70%{transform:translateY(4px)}to{transform:translateY(0)}}
@keyframes th61-tuck{0%{transform:translateY(-8px) rotate(10deg)}65%{transform:translateY(3px) rotate(-3deg)}}
@keyframes th61-rising{from{transform:translateY(10px);opacity:0}25%{opacity:1}to{transform:translateY(-26px);opacity:0}}
@keyframes th61-swing{from{transform:scale(.28,1) rotate(-19deg)}80%{transform:scale(1.03,1) rotate(2deg)}}
@media(prefers-reduced-motion:reduce){.th61 *{animation:none!important;transition:none!important}.th61 .th61-rising{display:none}}
</style>`;

function moon(s: State): string {
  const steps = s.heads.length - 2;
  const remaining = 7 - steps;
  const dots = Array.from({ length: 8 }, (_, i) => {
    const x = 102 + i * 36;
    const y = 46 - i * (7 - i) * 1.15;
    if (i === steps) return `<g transform="translate(${x} ${y})"><circle class="th61-pulse" r="37" fill="url(#th61-light)"/>
      <path d="M6-15A16 16 0 1 0 16 6Q-5 10 6-15" fill="#ffe497" stroke="#fff4cd" stroke-width="2"/>
      <use href="#th61-star" x="12" y="-9"/></g>`;
    return `<circle cx="${x}" cy="${y}" r="4.5" fill="${i < steps ? '#ffda86' : '#527774'}" stroke="#b6c49a" stroke-width="1.5"/>`;
  }).join('');
  return `<path d="M102 46Q228-10 354 46" stroke="#8ea690" stroke-width="2" stroke-dasharray="3 4" fill="none"/>
    <text x="33" y="46" font-size="17">入夜</text>${dots}
    <g transform="translate(393 39)" stroke="#ffbd66" stroke-width="2" fill="#ed9650">
      <circle r="8"/><path d="M0-14v3M0 11v3M-14 0h3M11 0h3M-10-10l2 2M8 8l2 2M-10 10l2-2M8-8l2-2" stroke-linecap="round"/>
    </g><text x="477" y="46" text-anchor="middle" font-size="19">${remaining ? `还剩 <tspan font-size="28" fill="#ffc275">${remaining}</tspan> 位` : '天亮了'}</text>
    <rect x="551" y="14" width="226" height="48" rx="24" fill="#102928" stroke="#567765" stroke-width="2"/>
    <use href="#th61-heart" transform="translate(575 39) scale(1.15)"/>
    <text x="593" y="45" font-size="18">安睡</text>
    <path d="M681 27v22" stroke="#456552" stroke-width="2"/>
    <text x="692" y="44" font-size="16" style="fill:var(--main)">目标 ${goal} 位</text>`;
}

function arrow(g: Guest, x: number, y: number, scale = 1): string {
  const d = direction[g];
  if (d < 0) return `<text x="${x}" y="${y + 5}" font-size="14" text-anchor="middle" style="fill:#ffe6b9">无尾</text>`;
  return `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${(d - 1) * 90})" color="#ffe8b4">
    <circle r="14" fill="#563328" stroke="#cd9458" stroke-width="1.7"/>
    <use href="#th61-arrow"/></g>`;
}

function waiting(s: State): string {
  const queue = s.guests.slice(s.heads.length + 1);
  return `<circle cx="674" cy="163" r="115" fill="url(#th61-light)" opacity=".68"/>
    <path d="M593 90Q661 69 751 92M586 202l-4-84M761 209l9-98" stroke="#f6bc68" stroke-width="2.8" stroke-linecap="round" fill="none"/>
    <circle cx="594" cy="89" r="4" fill="#ffce78"/><circle cx="751" cy="92" r="4" fill="#ffce78"/>
    <use href="#th61-star" x="614" y="121"/><use href="#th61-star" x="735" y="103"/>
    <path d="M573 209Q649 201 778 207L781 236Q710 247 573 240Z" fill="url(#th61-log)" stroke="#502c23" stroke-width="4"/>
    <path d="M579 213Q670 203 773 211M584 233q18 3 27 0m124-7 32-3" stroke="#ffcc79" stroke-width="2" fill="none"/>
    <text text-anchor="middle" x="676" y="265" font-size="15" letter-spacing="3" style="fill:#ffd89c">${queue.length ? '接下来' : '无人等候'}</text>
    ${queue.map((g, i) => `<g transform="translate(0 ${290 + 33 * i})">
      <use href="#th61-${g}-awake" transform="translate(630 1) scale(.33)"/>
      <text x="663" y="6" font-size="17" letter-spacing="2">${names[g]}</text>${arrow(g, 733, 0, .79)}
      ${i ? '<path d="M655-16h100" stroke="#526044" stroke-width="1"/>' : ''}</g>`).join('')}
    ${queue.length < 6 ? `<g transform="translate(680 ${queue.length < 4 ? 416 : 450})">
      <use href="#th61-frond" transform="scale(-.72 .72)"/><use href="#th61-frond" transform="scale(.72 .72)"/>
      <use href="#th61-star" y="-17"/></g>` : ''}`;
}

function source(g: Guest | undefined): string {
  if (!g) return '';
  const label = direction[g] < 0 ? '无尾' : `尾巴朝${['上', '右', '下', '左'][direction[g]]}`;
  return `<button type="button" class="th61-guest" data-drag="g0" aria-label="拖动或点选${names[g]}，${label}">
    <svg width="204" height="167" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="69" ry="10" fill="#3c211b" opacity=".55"/>
      <g class="th61-visitor">
        ${g === 'rabbit' ? '' : `<use href="#th61-tail-${g}" transform="translate(66 104) rotate(-14) scale(.69)"/>`}
        <use href="#th61-${g}-awake" transform="translate(${g === 'rabbit' ? 102 : 85} 73) scale(1.2)"/>
      </g>
      <text x="89" y="153" text-anchor="middle" style="fill:#42261f" font-size="18">${names[g]} · 拖我</text>${arrow(g, 159, 146, .96)}
    </svg></button>`;
}

function angle(a: number, b: number): number {
  return Math.atan2(cy(b) - cy(a), cx(b) - cx(a)) * 180 / Math.PI;
}

function room(s: State, preview = false): string {
  const last = s.heads.length - 1;
  const tails = s.tails.map((t, i) => {
    if (t < 0) return '';
    const swing = !preview && (i === last || i === s.bumped);
    const head = s.heads[i]!;
    const guest = s.guests[i]!;
    const turn = angle(head, t);
    return `<g transform="translate(${cx(head)} ${cy(head)}) rotate(${turn})"><g class="${swing ? 'th61-swing' : ''}">
      <use href="#th61-tail-${guest}"/>
      <g transform="translate(60 6) rotate(${-turn})">${arrow(guest, 0, 0, .74)}</g>
    </g></g>`;
  }).join('');
  const residents = s.heads.map((head, i) => {
    const bit = 1 << i;
    const sleeping = s.sleeping & bit;
    const active = s.dozed & bit;
    const wake = s.woke & bit;
    const mood = sleeping ? 'sleep' : 'awake';
    const motion = preview ? '' : active ? 'th61-tuck' : wake ? 'th61-woke' :
      i === last && i > 1 ? 'th61-land' : sleeping ? 'th61-rest' : 'th61-shiver';
    const status = sleeping ? `<use href="#th61-heart" x="33" y="-35"/>
      <text x="-43" y="-30" style="fill:#fff5bc" font-size="16" stroke="#3e4230" stroke-width="3">z</text>
      ${active && !preview ? '<g class="th61-rising"><use href="#th61-heart" transform="translate(17 -29) scale(.8)"/></g>' : ''}`
      : `<path d="M-43-23l-5 5 5 5M43-23l5 5-5 5" stroke="${wake ? '#ffb37c' : '#a4dace'}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    return `<g transform="translate(${cx(head)} ${cy(head)})"><g class="${motion}">
      <use href="#th61-${s.guests[i]}-${mood}"/></g>${status}</g>`;
  }).join('');
  let print = '';
  if (preview && s.bumped >= 0) {
    const owner = s.heads[s.bumped]!;
    print = `<use href="#th61-print-${s.guests[s.bumped]}" transform="translate(${cx(owner)} ${cy(owner)}) rotate(${angle(owner, s.heads[last]!)})"/>`;
  }
  return `<g transform="translate(32 88)">${tails}${residents}${print}</g>`;
}

function hint(s: State, preview = false): string {
  const done = s.heads.length === 9;
  const gained = population(s.dozed);
  const lost = population(s.woke);
  let message: string;
  if (preview) message = `放这里，${s.count} 位安睡${lost ? ` · ${lost} 位会醒` : ''}`;
  else if (done) message = `安睡 ${s.count}/9`;
  else if (s.heads.length === 2) message = '拖狐狸进窝，挨着别人的尾巴才睡';
  else if (s.bumped >= 0 && s.bumps === 1) message = '挤到尾巴了！绕主人顺时针找空窝';
  else if (gained || lost) message = [gained ? `${gained} 位刚睡着` : '', lost ? `${lost} 位醒了` : ''].filter(Boolean).join(' · ');
  else message = '没哄睡新客，试试让一条尾巴盖住好几位';
  const help = s.bumped >= 0 ? (s.tails[s.bumped] === -1 ? '四周没有空窝，被挤的尾巴缩回去了' : '旧尾巴先挪窝，新客再伸尾巴') :
    s.heads.length === 2 ? '只看上下左右 · 有尾巴的窝也能放' : '从箭头方向顺时针找空窝 · 尾巴只能盖别人';
  return `<text x="657" y="48" font-size="27" text-anchor="middle" style="fill:var(--hot)">${s.count}</text>
    <g text-anchor="middle"><text x="400" y="522" font-size="21">${message}</text>
    <text x="400" y="546" font-size="16" style="fill:var(--main)">${help}</text></g>`;
}

function drop(s: State, cell: number): string {
  const after = place(s, cell);
  const x = 32 + cx(cell) - 64;
  const y = 88 + cy(cell) - 64;
  const contents = after.bumped < 0 ? '空窝' : `${names[s.guests[after.bumped]!]}的尾巴`;
  return `<button type="button" class="th61-drop" data-drop="d${cell}" style="left:${x}px;top:${y}px"
    aria-label="第${Math.floor(cell / 4) + 1}行第${cell % 4 + 1}列，${contents}，放下后${after.count}位安睡">
    <span data-play="${moveId(s, cell)}" data-from="g0" hidden></span>
    <svg class="th61-preview" width="800" height="560" style="left:${-x}px;top:${-y}px" aria-hidden="true">${room(after, true)}${hint(after, true)}</svg>
  </button>`;
}

export function render(state: State): string {
  const next = state.guests[state.heads.length];
  const rings = population(state.dozed);
  const targets = next ? cells.filter(i => !state.heads.includes(i)).map(i => drop(state, i)).join('') : '';
  return `${css}<div class="th61"${rings ? ` data-rings="${rings}"` : ''}${next ? '' : ' data-flight="500"'}>
    <svg width="800" height="560" role="img" aria-label="${state.count}位安睡，天亮时需要${goal}位安睡">
      <defs>${sprites}</defs>${forest}${moon(state)}${waiting(state)}
      <g class="th61-now">${room(state)}${hint(state)}</g>
    </svg>${source(next)}${targets}</div>`;
}
