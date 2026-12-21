import { names, sprites } from '../../../entries/61d96e9cf3/src/animals';
import { cells, direction, moveId, neighbors, population, type Guest } from '../../../entries/61d96e9cf3/src/core/game';
import { cx, cy, forest } from '../../../entries/61d96e9cf3/src/forest';
import { place, type State } from './core/game';

const aiming = '.inn-bed[data-eligible]:is(:hover,:focus-visible,[data-over])';
const css = `<style>
.inn,.inn *{box-sizing:border-box}
.inn{position:relative;width:800px;height:560px;overflow:hidden;color:#fff2ce;font:700 18px/1.3 system-ui,sans-serif;isolation:isolate}
.inn svg{position:absolute;display:block;inset:0;overflow:visible;pointer-events:none}
.inn text{fill:currentColor;paint-order:stroke;stroke-linejoin:round}
.inn button{position:absolute;appearance:none;padding:0;margin:0;border:none;outline:none;overflow:visible;background:none;color:inherit;font:inherit;user-select:none;touch-action:none}
.inn .inn-guest{left:573px;top:77px;width:204px;height:167px;cursor:grab;border-radius:48% 48% 15% 15%}
.inn .inn-guest:active{cursor:grabbing}
.inn .inn-guest:is(:focus-visible,[data-chosen]){outline:3px solid #ffdf80;box-shadow:0 0 20px #ffa75d96,inset 0 0 35px #ffce7055}
.inn .inn-guest:is(:hover,[data-chosen]) .inn-visitor{transform:translateY(-5px);filter:drop-shadow(0 1px 4px #ffdb91)}
.inn .inn-visitor{transition:transform .18s}
.inn .inn-bed{width:128px;height:128px}
.inn .inn-bed:after{content:'';position:absolute;inset:5px 4px 3px;border:3px dashed transparent;border-radius:50%;pointer-events:none}
.inn .inn-bed[data-eligible]{cursor:pointer}
.inn .inn-bed[data-eligible]:after,.inn .inn-bed:focus-visible:after{border-color:#abe99d;box-shadow:inset 0 0 16px #b4fa8955,0 0 8px #183623}
.inn ${aiming}:after{border:4px solid #ffe380;box-shadow:0 0 12px #ffd575,inset 0 0 9px #ffcc6a}
.inn .inn-preview{display:none;z-index:2}
.inn ${aiming} .inn-preview{display:block}
.inn .inn-bed[data-over]{z-index:3}
.inn:has(${aiming}) .inn-now{visibility:hidden}
.inn:has([data-over]) .inn-bed:not([data-over]) .inn-preview{display:none}
.inn .inn-rest{animation:inn-rest 2.3s ease-in-out infinite alternate}
.inn .inn-shiver{animation:inn-shiver 3.6s ease-in-out infinite}
.inn .inn-woke{animation:inn-shiver .85s ease-out 2}
.inn .inn-land{animation:inn-land .36s cubic-bezier(.2,.9,.4,1.3)}
.inn .inn-tuck{animation:inn-tuck .48s ease-out;transform-box:fill-box;transform-origin:center}
.inn .inn-rise{animation:inn-rise .95s ease-out both}
.inn .inn-swing{animation:inn-swing .36s ease-out;transform-origin:0 0}
.inn .inn-warm{animation:inn-warm .65s ease-out}
@keyframes inn-rest{to{transform:translateY(2px)}}
@keyframes inn-shiver{0%,20%,100%{transform:translateX(0)}4%,12%{transform:translateX(2px)}8%,16%{transform:translateX(-2px)}}
@keyframes inn-land{from{opacity:.4;transform:translateY(-14px)}70%{transform:translateY(4px)}to{transform:translateY(0)}}
@keyframes inn-tuck{0%{transform:translateY(-8px) rotate(10deg)}65%{transform:translateY(3px) rotate(-3deg)}}
@keyframes inn-rise{from{transform:translateY(10px);opacity:0}25%{opacity:1}to{transform:translateY(-24px);opacity:0}}
@keyframes inn-swing{from{transform:scale(.28,1) rotate(-19deg)}80%{transform:scale(1.03,1) rotate(2deg)}}
@keyframes inn-warm{from{stroke-dashoffset:32;opacity:.25}to{stroke-dashoffset:0;opacity:1}}
@media(prefers-reduced-motion:reduce){.inn *{animation:none!important;transition:none!important}.inn .inn-rise{display:none}}
</style>`;

// Heavy roots, ferns and mushrooms fill the unused parts of the tree hollow.
function roots(beds: readonly number[]): string {
  return `<g transform="translate(32 88)">${cells.filter(i => !beds.includes(i)).map(i => `
    <g transform="translate(${cx(i)} ${cy(i)}) scale(${i % 2 ? -1 : 1} 1)">
      <path d="M-63 0Q-65-54-20-57Q12-64 42-48Q63-37 63 6Q64 62 7 64Q-63 65-63 0" fill="#1c3731"/>
      <path d="M-58 36Q-27 51 6 18T56-43Q30-30 5-33T-48-23Q-18-16 12-17Q-19 17-58 36Z" fill="#49332c" stroke="#172828" stroke-width="5" stroke-linejoin="round"/>
      <path d="M-45 32Q-12 23 18-10L47-36M-26-23Q-6-26 20-22" fill="none" stroke="#855438" stroke-width="4" stroke-linecap="round"/>
      <use href="#th61-frond" transform="translate(-40 13) rotate(-34) scale(.87)"/>
      <use href="#th61-frond" transform="translate(-12 43) rotate(-12) scale(.92)"/>
      <use href="#th61-cap" transform="translate(20 10) rotate(13) scale(${i % 3 ? .82 : 1.13})"/>
      <use href="#th61-cap" transform="translate(-3 23) rotate(-16) scale(.55)"/>
    </g>`).join('')}</g>`;
}

function moon(s: State): string {
  const total = s.guests.length - s.startAt;
  const step = s.heads.length - s.startAt;
  const dots = Array.from({ length: total + 1 }, (_, i) => {
    const t = i / total;
    const x = 102 + 252 * t;
    const y = 46 - 112 * t * (1 - t);
    return i === step ? `<g transform="translate(${x} ${y})"><circle r="37" fill="url(#th61-light)"/>
      <path d="M6-15A16 16 0 1 0 16 6Q-5 10 6-15" fill="#ffe497" stroke="#fff4cd" stroke-width="2"/>
      <use href="#th61-star" x="12" y="-9"/></g>` :
      `<circle cx="${x}" cy="${y}" r="4.5" fill="${i < step ? '#ffda86' : '#527774'}" stroke="#b6c49a" stroke-width="1.5"/>`;
  }).join('');
  return `<path d="M102 46Q228-10 354 46" stroke="#8ea690" stroke-width="2" stroke-dasharray="3 4" fill="none"/>
    <text x="33" y="46" font-size="17">入夜</text>${dots}
    <g transform="translate(393 39)" stroke="#ffbd66" stroke-width="2" fill="#ed9650">
      <circle r="8"/><path d="M0-14v3M0 11v3M-14 0h3M11 0h3M-10-10l2 2M8 8l2 2M-10 10l2-2M8-8l2-2" stroke-linecap="round"/>
    </g><text x="477" y="46" text-anchor="middle" font-size="19">${total === step ? '天亮了' : `还剩 <tspan font-size="28" fill="#ffc275">${total - step}</tspan> 位`}</text>
    <rect x="551" y="14" width="226" height="48" rx="24" fill="#102928" stroke="#567765" stroke-width="2"/>
    <use href="#th61-heart" transform="translate(575 39) scale(1.15)"/>
    <text x="593" y="45">安睡</text><path d="M681 27v22" stroke="#456552" stroke-width="2"/>
    <text x="692" y="44" font-size="16" color="#ade5a3">目标 ${s.target} 位</text>`;
}

function arrow(g: Guest, x: number, y: number, scale = 1): string {
  if (g === 'rabbit') return `<text x="${x}" y="${y + 5}" font-size="14" text-anchor="middle">无尾</text>`;
  return `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${(direction[g] - 1) * 90})" color="#ffe8b4">
    <circle r="14" fill="#563328" stroke="#cd9458" stroke-width="1.7"/><use href="#th61-arrow"/></g>`;
}

function waiting(s: State): string {
  const queue = s.guests.slice(s.heads.length + 1);
  return `<circle cx="674" cy="163" r="115" fill="url(#th61-light)" opacity=".68"/>
    <path d="M593 90Q661 69 751 92M586 202l-4-84M761 209l9-98" stroke="#f6bc68" stroke-width="2.8" stroke-linecap="round" fill="none"/>
    <use href="#th61-star" x="614" y="121"/><use href="#th61-star" x="735" y="103"/>
    <path d="M573 209Q649 201 778 207L781 236Q710 247 573 240Z" fill="url(#th61-log)" stroke="#502c23" stroke-width="4"/>
    <path d="M579 213Q670 203 773 211M584 233q18 3 27 0m124-7 32-3" stroke="#ffcc79" stroke-width="2" fill="none"/>
    <text text-anchor="middle" x="676" y="265" font-size="15" letter-spacing="3" color="#ffd89c">${queue.length ? '接下来' : '无人等候'}</text>
    ${queue.map((g, i) => `<g transform="translate(0 ${290 + 33 * i})">
      <use href="#th61-${g}-awake" transform="translate(630 1) scale(.33)"/>
      <text x="663" y="6" font-size="17" letter-spacing="2">${names[g]}</text>${arrow(g, 733, 0, .79)}
      ${i ? '<path d="M655-16h100" stroke="#526044"/>' : ''}</g>`).join('')}
    ${queue.length < 6 ? `<g transform="translate(680 ${queue.length < 4 ? 416 : 450})">
      <use href="#th61-frond" transform="scale(-.72 .72)"/><use href="#th61-frond" transform="scale(.72 .72)"/>
      <use href="#th61-star" y="-17"/></g>` : ''}`;
}

function source(g: Guest): string {
  const label = g === 'rabbit' ? '无尾' : `尾巴朝${['上', '右', '下', '左'][direction[g]]}`;
  return `<button type="button" class="inn-guest" data-drag="g0" aria-label="拖动或点选${names[g]}，${label}">
    <svg width="204" height="167" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="69" ry="10" fill="#3c211b" opacity=".55"/>
      <g class="inn-visitor">
        ${g === 'rabbit' ? '' : `<use href="#th61-tail-${g}" transform="translate(66 104) rotate(-14) scale(.69)"/>`}
        <use href="#th61-${g}-awake" transform="translate(${g === 'rabbit' ? 102 : 85} 73) scale(1.2)"/>
      </g>
      <text x="86" y="153" text-anchor="middle" color="#42261f">拖我入窝</text>${arrow(g, 159, 146, .96)}
    </svg></button>`;
}

function angle(a: number, b: number): number {
  return Math.atan2(cy(b) - cy(a), cx(b) - cx(a)) * 180 / Math.PI;
}

function room(s: State, preview: boolean): string {
  const last = s.heads.length - 1;
  const played = s.heads.length > s.startAt;
  const tails = s.tails.map((t, i) => {
    if (t < 0) return '';
    const head = s.heads[i]!;
    const swing = !preview && played && (i === last || i === s.bumped);
    let warmth = '';
    for (const [j, guest] of s.heads.entries()) {
      if (i === j || !(neighbors[t]! & (1 << guest))) continue;
      warmth += `<g transform="translate(${cx(t)} ${cy(t)}) rotate(${angle(t, guest)})">
        <path class="${preview ? '' : 'inn-warm'}" d="M39 0H83" stroke="#ffe392" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 8"/>
        <use href="#th61-star" x="62"/></g>`;
    }
    return `<g transform="translate(${cx(head)} ${cy(head)}) rotate(${angle(head, t)})"><g class="${swing ? 'inn-swing' : ''}">
      <use href="#th61-tail-${s.guests[i]}"/>
      <g transform="translate(61 6) scale(.74)" color="#ffedbb"><circle r="14" fill="#633328"/><use href="#th61-arrow"/></g>
    </g></g>${warmth}`;
  }).join('');
  const residents = s.heads.map((head, i) => {
    const bit = 1 << i;
    const sleeping = s.sleeping & bit;
    const active = s.dozed & bit;
    const wake = s.woke & bit;
    const motion = preview ? '' : active ? 'inn-tuck' : wake ? 'inn-woke' :
      i === last && played ? 'inn-land' : sleeping ? 'inn-rest' : 'inn-shiver';
    const status = sleeping ? `<use href="#th61-heart" x="33" y="-35"/>
      <text x="-43" y="-30" font-size="16" stroke="#3e4230" stroke-width="3">z</text>
      ${active && !preview ? '<g class="inn-rise"><use href="#th61-heart" transform="translate(17 -29) scale(.8)"/></g>' : ''}`
      : `<path d="M-43-23l-5 5 5 5M43-23l5 5-5 5" stroke="${wake ? '#ffb37c' : '#a4dace'}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    return `<g transform="translate(${cx(head)} ${cy(head)})"><g class="${motion}">
      <use href="#th61-${s.guests[i]}-${sleeping ? 'sleep' : 'awake'}"/></g>${status}</g>`;
  }).join('');
  let print = '';
  if (preview && s.bumped >= 0) {
    const owner = s.heads[s.bumped]!;
    print = `<use href="#th61-print-${s.guests[s.bumped]}" transform="translate(${cx(owner)} ${cy(owner)}) rotate(${angle(owner, s.heads[last]!)})"/>`;
  }
  return `<g transform="translate(32 88)">${tails}${residents}${print}</g>`;
}

function feedback(s: State, welcome: string, preview: boolean): string {
  const gained = population(s.dozed);
  const lost = population(s.woke);
  const first = s.heads.length === s.startAt;
  const done = s.heads.length === s.guests.length;
  let message: string;
  if (preview) message = `放在这里，${s.count} 位安睡${lost ? `，${lost} 位会醒` : ''}`;
  else if (first) message = welcome || `月亮落山前，接完 ${s.guests.length - s.startAt} 位客人`;
  else if (done) message = `天亮了，${s.count} 位安睡`;
  else if (gained || lost) message = [gained ? `${gained} 位刚睡着` : '', lost ? `${lost} 位醒了` : ''].filter(Boolean).join('，');
  else message = '没有新客睡着';

  let detail: string;
  if (s.bumped >= 0) {
    const owner = names[s.guests[s.bumped]!];
    detail = s.tails[s.bumped] === -1 ? `${owner}身边没有空窝，尾巴缩回去了` : `${owner}的尾巴被挤到下一个空窝`;
  } else if (welcome && first && s.tails.some(t => t >= 0)) {
    detail = '从箭头起顺时针找空窝，旧尾先挪，新尾再伸';
  } else if (welcome && !done) {
    detail = '上下左右挨着别人的尾巴才睡，自己的不算';
  } else {
    detail = `天亮时至少 ${s.target} 位安睡`;
  }
  return `<text x="657" y="48" font-size="27" text-anchor="middle" color="#ffbd79">${s.count}</text>
    <g text-anchor="middle"><text x="400" y="522" font-size="21">${message}</text>
    <text x="400" y="546" font-size="16" color="#ade5a3">${detail}</text></g>`;
}

function drop(s: State, cell: number, welcome: string): string {
  const after = place(s, cell);
  const x = 32 + cx(cell) - 64;
  const y = 88 + cy(cell) - 64;
  const contents = after.bumped < 0 ? '空窝' : `${names[s.guests[after.bumped]!]}的尾巴`;
  return `<button type="button" class="inn-bed" data-drop="d${cell}" style="left:${x}px;top:${y}px"
    aria-label="第${Math.floor(cell / 4) + 1}行第${cell % 4 + 1}列，${contents}，放下后${after.count}位安睡">
    <span data-from="g0" data-play="${moveId(s, cell)}" hidden></span>
    <svg class="inn-preview" width="800" height="560" style="left:${-x}px;top:${-y}px" aria-hidden="true">${room(after, true)}${feedback(after, welcome, true)}</svg>
  </button>`;
}

export function render(s: State, welcome: string): string {
  const next = s.guests[s.heads.length];
  const rings = population(s.dozed);
  const targets = next ? s.beds.filter(i => !s.heads.includes(i)).map(i => drop(s, i, welcome)).join('') : '';
  return `${css}<div class="inn" tabindex="-1"${rings ? ` data-rings="${rings}"` : ''}${rings > 1 ? ' data-chime' : ''}${next ? '' : ' data-flight="500"'}>
    <svg width="800" height="560" role="img" aria-label="${s.count}位安睡，天亮时需要${s.target}位安睡">
      <defs>${sprites}</defs>${forest}${roots(s.beds)}${moon(s)}${waiting(s)}
      <g class="inn-now">${room(s, false)}${feedback(s, welcome, false)}</g>
    </svg>${next ? source(next) : ''}${targets}</div>`;
}
