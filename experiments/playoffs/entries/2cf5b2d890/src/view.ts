import { choices, names, type Choice, type State, type Swing } from './core/game';
import { art } from './art';
import { instruments } from './instruments';
import { sea } from './scene';

const css = `<style>
.wr2-game,.wr2-game *{box-sizing:border-box}
.wr2-game{position:absolute;inset:0;width:800px;height:560px;overflow:hidden;background:var(--bg);font:700 17px/1.3 system-ui,"Microsoft YaHei",sans-serif;isolation:isolate}
.wr2-game svg{display:block;pointer-events:none;width:800px;height:560px;font-family:inherit;font-weight:inherit}
.wr2-game .wr2-tap{appearance:none;position:absolute;width:48px;height:48px;padding:0;border:0;border-radius:50%;background:transparent;cursor:pointer;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent}
.wr2-game .wr2-tap:focus-visible{outline:3px solid white;outline-offset:4px}
.wr2-game .wr2-tap:active{background:#ffffff30}
.wr2-preview{opacity:0;transition:opacity .13s}
.wr2-game:has(.wr2-dive:is(:hover,:focus-visible)) .wr2-to-dive,
.wr2-game:has(.wr2-left:is(:hover,:focus-visible)) .wr2-to-left,
.wr2-game:has(.wr2-rise:is(:hover,:focus-visible)) .wr2-to-rise,
.wr2-game:has(.wr2-right:is(:hover,:focus-visible)) .wr2-to-right{opacity:1}
.wr2-game:has(.wr2-grab:is(:hover,:focus-visible)) .wr2-grabbable{filter:brightness(1.35)}
.wr2-breathe{animation:wr2-breathe 2.9s ease-in-out infinite}
.wr2-drift{animation:wr2-drift 3.4s ease-in-out infinite}
.wr2-pulse{animation:wr2-pulse 1.6s ease-out infinite}
.wr2-blink{animation:wr2-blink 1.8s ease-in-out infinite}
.wr2-turn,.wr2-counter,.wr2-shift,.wr2-sweep,.wr2-falling,.wr2-pin,.wr2-arrive,.wr2-pocket,.wr2-reveal,.wr2-line{animation-duration:.4s;animation-fill-mode:both;animation-timing-function:cubic-bezier(.42,0,.18,1)}
.wr2-turn{animation-name:wr2-turn}.wr2-counter{animation-name:wr2-counter}.wr2-shift{animation-name:wr2-shift}.wr2-sweep{animation-name:wr2-sweep}.wr2-falling{animation-name:wr2-falling;animation-timing-function:ease-in}.wr2-pin{animation-name:wr2-pin}.wr2-arrive{animation-name:wr2-arrive}.wr2-pocket{animation-name:wr2-pocket}.wr2-reveal{animation-name:wr2-reveal}.wr2-line{animation-name:wr2-line}
@keyframes wr2-breathe{50%{transform:translateY(-2.5px) rotate(-2deg)}}
@keyframes wr2-drift{50%{transform:translate(-3px,-10px);opacity:.5}}
@keyframes wr2-pulse{0%{transform:scale(.88);opacity:.97}100%{transform:scale(1.48);opacity:0}}
@keyframes wr2-blink{0%,100%{transform:scale(.64);opacity:.55}50%{transform:scale(1.13);opacity:1}}
@keyframes wr2-turn{from{transform:rotate(-90deg)}to{transform:rotate(0)}}
@keyframes wr2-counter{from{transform:rotate(90deg)}to{transform:rotate(0)}}
@keyframes wr2-shift{from{transform:translateY(var(--wr2-start))}to{transform:translateY(var(--wr2-end))}}
@keyframes wr2-sweep{0%{stroke-dashoffset:124;opacity:1}75%{stroke-dashoffset:0;opacity:.9}100%{stroke-dashoffset:0;opacity:0}}
@keyframes wr2-falling{0%,48%{opacity:1;transform:none}100%{opacity:0;transform:translate(10px,45px) scale(.62) rotate(21deg)}}
@keyframes wr2-pin{0%,40%{opacity:1;transform:none}100%{opacity:0;transform:translate(43px,-25px) rotate(265deg)}}
@keyframes wr2-line{0%,60%{opacity:1}100%{opacity:0}}
@keyframes wr2-reveal{0%,50%{opacity:0}100%{opacity:1}}
@keyframes wr2-arrive{0%,60%{opacity:0;transform:scale(.3)}85%{opacity:1;transform:scale(1.2)}100%{opacity:1;transform:scale(1)}}
@keyframes wr2-pocket{from{transform:translateY(50px) scale(1)}to{transform:translateY(19px) scale(.32)}}
@media(prefers-reduced-motion:reduce){.wr2-game *{animation-duration:.001s;animation-iteration-count:1;transition:none}}
</style>`;

const angle = { dive: 0, left: 90, rise: 180, right: -90 };
const direction = { dive: '向下', left: '向左', rise: '向上', right: '向右' };
const cx = (column: number) => 90 + 110 * column;
const cy = (row: number) => 55 + 110 * row;
const rx = (i: number) => 145 + 110 * (i % 4);
const ry = (i: number) => 110 + 110 * Math.floor(i / 4);
const arc = 'M55 -55A77.782 77.782 0 0 1 55 55';

const plank = `
<path d="M-11 -52L0 -56L12 -52L17 -8L13 19L14 52L3 55L-12 51L-17 4Z" transform="translate(3 4)" fill="#06192d" opacity=".63"/>
<path d="M-12 -52L-5 -50L0 -54L12 -52L10 -34L17 -6L13 19L14 51L3 52L-3 48L-12 51L-17 4Z" fill="url(#wr2-wood)" stroke="#112d3e" stroke-width="2"/>
<path d="M-10 -48L-11 -17M5 -48L8 -29M-10 28L-8 45M8 23L11 49" stroke="#70ada9" stroke-width="2" opacity=".48"/>
<path d="M-3 -47L-6 -21M2 29L-1 46M5 39L6 30" stroke="#08293c" stroke-width="1.8"/>
<path d="M-15 -42L13 -40L13 -33L-15 -35ZM-15 34L15 32L15 39L-14 41Z" fill="url(#wr2-metal)" stroke="#17293a" stroke-width="1.6"/>
<path d="M-21 -19L-13 -29L12 -29L20 -18L21 15L11 24L-12 24L-21 16Z" fill="#16384b" stroke="#082233" stroke-width="2"/>`;
const pin = `<circle cy="1.5" r="6" fill="#071f31"/><circle r="4.8" fill="url(#wr2-gold)" stroke="#ffefac" stroke-width="1.3"/><path d="M-2.6 1.3L2.6 -1.3" stroke="#65331b" stroke-width="1.7"/>`;

function rib(n: number, count: number, active: boolean, used: boolean): string {
  if (!count && !used) return '';
  const glow = active ? `<circle r="51" fill="url(#wr2-halo)"/><circle class="wr2-pulse" r="25" fill="none" stroke="#baffea" stroke-width="2.5"/>` : '';
  const nail = count === 2 ? `<g transform="translate(-7 -27)">${pin}</g><g transform="translate(7 -27)">${pin}</g>` : `<g transform="translate(0 -27)">${pin}</g>`;
  const loose = used ? `<g transform="translate(${count ? 7 : 0} -27)"><g class="wr2-pin">${pin}</g></g>` : '';
  return `<g transform="translate(${rx(n)} ${ry(n)})">
    <g ${!count ? 'class="wr2-falling"' : ''}>
      <g transform="skewX(${n % 2 === 0 ? -4 : 4})">${plank}</g>
      ${glow}${count ? nail : ''}
      <circle cy="3" r="22" fill="#041a2c" stroke="#071a29" stroke-width="4"/>
      <circle r="19" fill="${active ? '#0d4651' : '#0c293b'}" stroke="url(#wr2-${active ? 'light' : 'metal'})" stroke-width="${active ? 7 : 5}"/>
      <path d="M-17 -6Q-14 -15 -6 -17" fill="none" stroke="${active ? '#fff' : '#ffe4a4'}" stroke-width="2.5" stroke-linecap="round"/>
      <text y="7" text-anchor="middle" font-size="20" font-weight="900" fill="${active ? '#e6fff7' : '#e6d6ae'}">${count || 1}</text>
    </g>${loose}
  </g>`;
}

function arrow(s: State, c: Swing): string {
  const x = rx(c.ring), y = ry(c.ring);
  const toX = cx(c.x), toY = cy(c.y);
  return `<g class="${s.last ? 'wr2-reveal' : ''}">
    <g transform="translate(${x} ${y}) rotate(${angle[c.id]})" stroke-linecap="round" stroke-linejoin="round">
      <path d="M76 -16A78 78 0 0 1 65 43M63 29L65 43L79 39" fill="none" stroke="#063242" stroke-width="9"/>
      <path d="M76 -16A78 78 0 0 1 65 43M63 29L65 43L79 39" fill="none" stroke="var(--main)" stroke-width="4.5"/>
    </g>
    <g class="wr2-preview wr2-to-${c.id}">
      <path d="M${x} ${y}L${cx(s.x)} ${cy(s.y)}" stroke="#fff2ae" stroke-width="3"/>
      <path d="${arc}" transform="translate(${x} ${y}) rotate(${angle[c.id]})" stroke="white" stroke-width="3" fill="none" stroke-dasharray="5 5"/>
      <g transform="translate(${toX} ${toY})"><circle r="12" fill="none" stroke="#dbfff6" stroke-width="2"/><use href="#wr2-diver" opacity=".54" transform="translate(0 ${c.y === 4 ? -39 : 0}) scale(.73)"/></g>
    </g>
  </g>`;
}

function finds(s: State, selectable: boolean): string {
  return s.floor.map((item, index) => {
    if (s.bag.includes(item)) return '';
    const ready = selectable && s.x === index + 1;
    return `<g transform="translate(${cx(index + 1)} 500)">
      <ellipse cy="16" rx="34" ry="7" fill="#021424" opacity=".75"/>
      <circle r="40" fill="url(#wr2-gleam)"/>
      <g transform="translate(-23 -17)"><g class="wr2-blink"><use href="#wr2-spark"/></g></g>
      <use href="#wr2-${item}" ${ready ? 'class="wr2-grabbable"' : ''}/>
      ${ready ? `<g class="wr2-reveal"><circle r="25" fill="none" stroke="#ffed92" stroke-width="3"/><circle r="25" class="wr2-pulse" stroke="#ffed92" stroke-width="2" fill="none"/>
        <g transform="translate(21 -3) rotate(-28)"><path d="M0 20L-8 8Q-7 4 -3 7L0 10V-4Q3 -8 6 -4V3Q11 0 12 5Q16 3 18 8Q23 8 21 16L18 23H3Z" fill="#fff7d5" stroke="#402623" stroke-width="2.3" stroke-linejoin="round"/></g>
        <text x="46" y="13" fill="#fff0ba" stroke="#052333" stroke-width="5" paint-order="stroke" font-size="16">−1氧</text></g>` : ''}
    </g>`;
  }).join('');
}

function swimmer(s: State): string {
  const last = s.last;
  const carried = s.bag.map((item, i) => {
    const fresh = last?.kind === 'take' && item === last.relic;
    return `<g transform="translate(${i * 13 - (s.bag.length - 1) * 6.5} 0)"><g ${fresh ? 'class="wr2-pocket"' : 'transform="translate(0 19) scale(.32)"'}><use href="#wr2-${item}"/></g></g>`;
  }).join('');
  const body = `<g class="wr2-breathe">
    <g transform="translate(-29 -20)"><g class="wr2-drift"><use href="#wr2-bubble"/><use href="#wr2-bubble" transform="translate(-6 -14) scale(.6)"/></g></g>
    <use href="#wr2-diver"/>${carried}
  </g>`;
  const dy = s.y === 4 ? -45 : 0;
  if (last?.kind !== 'swing') return `<g transform="translate(${cx(s.x)} ${cy(s.y) + dy})">${body}</g>`;
  const x = rx(last.ring), y = ry(last.ring);
  const vx = cx(s.x) - x, vy = cy(s.y) - y;
  const oldDy = last.id === 'rise' && s.y === 3 ? -45 : last.id === 'dive' ? 0 : dy;
  return `<g transform="translate(${x} ${y})">
    <path class="wr2-sweep" d="${arc}" transform="rotate(${angle[last.id]})" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="124"/>
    <g class="wr2-turn">
      <g class="wr2-line"><path d="M0 0L${vx} ${vy}" stroke="#081d30" stroke-width="6"/><path d="M0 0L${vx} ${vy}" stroke="#ffdf85" stroke-width="3"/></g>
      <g transform="translate(${vx} ${vy})"><g class="wr2-counter"><g class="wr2-shift" style="--wr2-start:${oldDy}px;--wr2-end:${dy}px">${body}</g></g></g>
    </g>
  </g>`;
}

function hint(s: State, canTake: boolean): string {
  if (!s.last) return '点发光吊环下潜 · 顺时针荡一格';
  if (!s.oxygen) return '氧气耗尽，宝物沉入海底';
  if (!s.y) return s.bag.length ? `带回${s.bag.map(r => names[r]).join('、')}` : '空手出水，没能带回宝物';
  if (canTake) return `点${names[s.floor[s.x - 1]!]}挂上腰带，或继续摆荡`;
  if (s.bag.length) return '沿亮弧回到水面 · 出水后至少留 1 氧';
  if (s.y === 1 && s.oxygen === 12) return '环上数字是余钉 · 每荡掉一钉，钉尽环坠';
  return '按住亮环看落点 · 滑开取消 · 落在宝物上再点它';
}

function button(s: State, c: Choice): string {
  const take = c.kind === 'take';
  const label = take ? `拾取${names[c.relic]}，耗一氧` : `${direction[c.id]}荡一格，吊环剩${s.pins[c.ring]}钉，耗一氧`;
  const x = take ? cx(s.x) : rx(c.ring);
  const y = take ? 500 : ry(c.ring);
  return `<button type="button" class="wr2-tap wr2-${take ? 'grab' : c.id}" aria-label="${label}" data-play="${c.id}" style="left:${x - 24}px;top:${y - 24}px"></button>`;
}

export function render(s: State): string {
  const moves = choices(s);
  const swings = moves.filter((c): c is Swing => c.kind === 'swing');
  const canTake = moves.length !== swings.length;
  const lastRing = s.last?.kind === 'swing' ? s.last.ring : -1;
  const ribs = s.pins.map((count, i) => rib(i, count, swings.some(c => c.ring === i), lastRing === i)).join('');
  const feedback = s.last ? ` data-flight="400"${s.last.kind === 'take' ? ' data-rings="1"' : ''}` : '';
  const caption = moves.length || !s.y || !s.oxygen ? hint(s, canTake) : '无处借力，困在沉船中';
  return `${css}<div class="wr2-game"${feedback}>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560">
      ${art}${sea}${ribs}${finds(s, canTake)}${swings.map(c => arrow(s, c)).join('')}${swimmer(s)}${instruments(s)}
      <text x="310" y="548" font-size="17" text-anchor="middle" fill="var(--ink)" stroke="#051d30" stroke-width="5" paint-order="stroke">${caption}</text>
    </svg>
    ${moves.map(c => button(s, c)).join('')}
  </div>`;
}
