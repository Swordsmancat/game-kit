import { charts, rules, stepLimit, type State } from './core/game';
import { sky } from './sky';
import { bell, jewels, sparks } from './jewels';

const style = `
.wd{width:800px;height:560px;position:relative;overflow:hidden;background:#20183d;color:#faf4ff;font:18px/1.3 system-ui,'Microsoft YaHei',sans-serif;isolation:isolate;user-select:none}
.wd svg{display:block;width:800px;height:560px}
.wd button{position:absolute;width:68px;height:68px;border-radius:50%;border:0;padding:0;background:transparent;cursor:pointer;touch-action:manipulation}
.wd .wd-option{opacity:0;transition:opacity .14s;pointer-events:none}
.wd .wd-sleep{opacity:.103}
.wd .wd-bloom{animation:wd-unfold 1s ease-out both,wd-breathe 3.6s ease-in-out 1s infinite alternate;transform-origin:400px 269px}
.wd .wd-twinkle{animation:wd-twinkle 2.8s ease-in-out infinite alternate}
.wd .wd-halo{animation:wd-halo 1.9s infinite ease-out}
.wd .wd-orbit{animation:wd-orbit 10s infinite linear}
.wd .wd-pick{animation:wd-pick 1.6s infinite alternate ease-in-out}
.wd .wd-thread{stroke-dasharray:1;animation:wd-draw .19s ease-out both}
.wd .wd-light{animation:wd-light 2.1s var(--delay) infinite ease-in-out}
.wd .wd-spark{opacity:0;animation:wd-spark .68s .13s ease-out}
.wd .wd-land{animation:wd-land .37s ease-out both}
.wd .wd-bead{animation:wd-bead .65s ease-out}
.wd .wd-stuck{animation:wd-shake .4s .16s ease-out}
.wd .wd-off{outline:none}
.wd .wd-off:active,.wd .wd-off:focus{animation:wd-shake .27s ease-out}
@keyframes wd-unfold{from{opacity:.1;transform:scale(.93)}to{opacity:.64;transform:scale(1)}}
@keyframes wd-breathe{from{opacity:.64;transform:scale(1)}to{opacity:.41;transform:scale(1.02)}}
@keyframes wd-twinkle{0%{opacity:.32}58%{opacity:.87}100%{opacity:.5}}
@keyframes wd-halo{0%{opacity:0;transform:scale(.75)}19%{opacity:.95}100%{opacity:0;transform:scale(1.59)}}
@keyframes wd-orbit{to{transform:rotate(360deg)}}
@keyframes wd-pick{to{transform:scale(1.07)}}
@keyframes wd-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes wd-light{0%,36%,100%{opacity:0}14%{opacity:.94}}
@keyframes wd-spark{0%{opacity:0;transform:translateY(-6px) scale(.7)}20%{opacity:1}100%{opacity:0;transform:translateY(var(--reach)) scale(.3)}}
@keyframes wd-land{0%,29%{opacity:.12;transform:scale(.55)}64%{opacity:1;transform:scale(1.19)}100%{transform:scale(1)}}
@keyframes wd-bead{0%,100%{transform:rotate(0)}24%{transform:rotate(-23deg) scale(1.2)}52%{transform:rotate(19deg) scale(1.24)}75%{transform:rotate(-10deg)}}
@keyframes wd-shake{25%,65%{transform:translateX(-4px)}45%,80%{transform:translateX(4px)}}
@media(prefers-reduced-motion:reduce){.wd *{animation:none!important;transition:none!important}.wd .wd-bloom{opacity:.55}.wd .wd-light{opacity:0}.wd .wd-halo{opacity:.6}}
`;

const medals = [
  '<path d="M0 -3Q-22 -25 -18 -5Q-16 4 -10 3C-22 11 -8 21 0 5C8 21 22 11 10 3Q16 4 18 -5Q22 -25 0 -3Z"/><path d="M0 -1Q-2 -12 -7 -14M0 -1Q2 -12 7 -14" fill="none" stroke="#ffdb77" stroke-width="1.6"/>',
  '<path d="M-2 -18L-17 4H-2ZM1 -14V4H15ZM-19 7L-11 15H11L19 7Z"/>',
  '<path fill-rule="evenodd" d="M-21 0Q-6 -20 10 -3L19 -11V11L10 3Q-6 20 -21 0M-9 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>',
];

function hud(state: State, won: boolean, stuck: boolean) {
  const board = charts[state.chart]!;
  const badges = board.bells.map((_, i) => `<g transform="translate(${637 + i * 56} 29)">
    <g class="${state.rang && state.bells === i + 1 ? 'wd-bead' : ''}">${bell(i, state.bells)}</g>
  </g>`).join('');
  const status = stuck ? '线头打结了，前方没有可走的星轨' : won ? `星图「${board.name}」已点亮` :
    state.rang ? `第${'一二三'[state.bells - 1]}铃已醒　${state.bells < 3 ? `下一颗是第${'一二三'[state.bells]}铃` : '沿剩余星轨织到月牙'}` :
    '点按光圈里的星星，每条星轨只能走一次';
  return `<g font-weight="650" fill="#faf4ff">
   <path fill="#181437" fill-opacity=".88" d="M0 0H800V54H561L550 60H250L239 54H0Z"/>
   <path d="M0 54H237L249 60H551L563 54H800M193 16V40M523 16V40" stroke="#cba78f" stroke-opacity=".64" fill="none"/>
   <g transform="translate(45 27)" fill="url(#wd-gold)">${medals[state.chart]}</g>
   <text x="78" y="38" font-size="27" letter-spacing="4" font-family="'STKaiti','KaiTi',serif" font-weight="900">${board.name}</text>
   <g fill="#cfcef6" font-size="17"><text x="217" y="36">已织</text><text x="376" y="36">步数</text><text x="545" y="36">梦铃</text></g>
   <g font-size="25" font-weight="800"><text x="266" y="38" fill="#ffdb77">${state.steps}<tspan font-size="18" fill="#cfcef6"> / ${board.tracks.length}</tspan></text>
    <text x="424" y="38">${state.steps}<tspan font-size="18" fill="#cfcef6"> / ${stepLimit}</tspan></text></g>
   <path d="M655 29H675M711 29H731" stroke="#a891ac" stroke-width="2" stroke-dasharray="3 4"/>
   ${badges}
   <path d="M92 549Q177 480 290 480H510Q623 480 708 549L723 565H77Z" fill="#20183d" opacity=".93"/>
   <path d="M86 549Q177 476 290 476H385M415 476H510Q623 476 714 549M393 476L400 472L407 476L400 480Z" fill="none" stroke="#edbe97" stroke-width="1.5"/>
   <text x="400" y="508" font-size="21" text-anchor="middle" fill="${stuck ? '#ffadbf' : won || state.rang ? '#ffdb77' : '#faf4ff'}">${status}</text>
   <g transform="translate(236 535) scale(.66)"><use href="#wd-bell" fill="url(#wd-rose)"/></g>
   <g transform="translate(403 535) scale(.59)"><use href="#wd-moon"/></g>
   <text x="254" y="541" font-size="16" fill="#f8c2d5">按序唤醒三铃</text>
   <text x="422" y="541" font-size="16" fill="#f8c2d5">织完停在月牙</text>
  </g>`;
}

function position(star: number) {
  return { x: Math.floor(star / 10) * 100, y: 100 + (star % 10 - 1) * 85 };
}

function tracks(state: State, won: boolean) {
  let lines = '';
  for (const { a, b, bit } of charts[state.chart]!.tracks) {
    const latest = (a === state.previous && b === state.tip) || (b === state.previous && a === state.tip);
    const reverse = latest && b === state.previous;
    const start = position(reverse ? b : a);
    const finish = position(reverse ? a : b);
    const path = `M${start.x} ${start.y}L${finish.x} ${finish.y}`;
    if (!(bit & state.woven)) {
      lines += `<path d="${path}" stroke="#99b6ff" stroke-width="2.5" stroke-dasharray="5 7"/>`;
      continue;
    }
    const draw = latest ? ' class="wd-thread" pathLength="1"' : '';
    lines += `<path d="${path}" stroke="#ffbc55" opacity=".23" stroke-width="10"${draw}/>
      <path d="${path}" stroke="#ffdb77" stroke-width="4"${draw}/>
      <path d="${path}" stroke="#fff4bf" stroke-width="1.4"${draw}/>`;
    if (won) lines += `<path class="wd-light" d="${path}" style="--delay:${Math.log2(bit) * 48}ms" stroke="#fff9df" stroke-width="6" opacity="0"/>`;
  }
  return `<g fill="none" stroke-linecap="round">${lines}</g>`;
}

export function render(state: State): string {
  const board = charts[state.chart]!;
  const ending = rules.end(state);
  const won = ending?.won === true;
  const stuck = ending?.won === false;
  const choices = rules.moves(state);
  const tip = position(state.tip);
  let previews = '', stars = '', buttons = '', selectors = '';
  for (const star of board.stars) {
    const { x, y } = position(star);
    const here = state.tip === star;
    const finish = board.finish === star;
    const index = board.bells.indexOf(star);
    const move = `s${star}`;
    const legal = choices.includes(move);
    const lit = star === board.start || board.exits.get(star)!.some(link => state.woven & link.bit);
    if (legal) {
      selectors += `.wd:has(.wd-${move}:is(:hover,:focus-visible,:active)) .wd-to-${move}{opacity:1}`;
      previews += `<g class="wd-option wd-to-${move}"><path d="M${tip.x} ${tip.y}L${x} ${y}" stroke="#ffe8a4" stroke-width="4"/><circle cx="${x}" cy="${y}" r="34" fill="#fff" fill-opacity=".16" stroke="#ffdb77" stroke-width="2"/></g>`;
      const label = index >= 0 ? `梦铃${'一二三'[index]}` : finish ? '月牙' : lit ? '已点亮的星星' : '星星';
      buttons += `<button type="button" class="wd-${move}" data-play="${move}" style="left:${x - 34}px;top:${y - 34}px" aria-label="走向${label}，第${Math.round((y - 100) / 85) + 1}行第${x / 100}列"></button>`;
    }
    const target = legal ? `<g class="wd-pick"><circle r="26" fill="#443c77" stroke="#fff" stroke-width="3"/><circle r="29" fill="none" stroke="#d8e5ff" stroke-opacity=".49" stroke-width="2"/></g>` : '';
    const mark = index >= 0 ? bell(index, state.bells) : finish ? '<use href="#wd-moon"/>' :
      `<use href="#wd-${lit ? 'lit' : 'idle'}"/>`;
    const off = legal || ending ? '' : ' class="wd-off" tabindex="-1"';
    stars += `<g transform="translate(${x} ${y})"><g${off}>
      ${index === state.bells && !ending ? '<circle class="wd-halo" fill="none" r="24" stroke="#ffdb77" stroke-width="2.5"/>' : ''}
      ${target}
      ${here ? `<g class="${stuck ? 'wd-stuck' : state.steps ? 'wd-land' : ''}">
        ${stuck ? '<use href="#wd-knot"/>' : `${index >= 0 || finish ? `<circle r="36" fill="url(#wd-aura)"/>${mark}` : '<use href="#wd-needle"/>'}<g class="wd-orbit"><use href="#wd-orbit"/></g>`}
      </g>${state.steps ? sparks : ''}` : `${finish && lit ? '<circle r="24" fill="#ffdb77"/>' : ''}${mark}`}
      ${off ? '<circle r="32" fill="transparent"/>' : ''}
    </g></g>`;
  }
  const audio = state.rang ? ` data-rings="${state.bells}"` : '';
  const delay = won ? 1900 : stuck ? 850 : 0;
  return `<div class="wd" tabindex="-1"${audio}${delay ? ` data-flight="${delay}"` : ''}>
   <style>${style}${selectors}</style>
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560">
    ${sky(state.chart, won)}${jewels}${tracks(state, won)}${previews}${stars}${hud(state, won, stuck)}
   </svg>${buttons}</div>`;
}
