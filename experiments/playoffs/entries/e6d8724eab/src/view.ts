import { collision, distance, interval, lanes, passed, taps, type State } from './core/game';
import { banks, defs, repeat, sky, use } from './painting';
import { leftBank, river, span } from './river';

const style = `<style>
.wc-canal {--bg:#0d2840;--main:#61d5cd;--hot:#ff7162;--alt:#ffcf6c;--ink:#fff6dc;position:relative;width:800px;height:560px;overflow:hidden;isolation:isolate;background:var(--bg);color:var(--ink);font:16px/1.2 "Microsoft YaHei","PingFang SC",sans-serif;outline:none;user-select:none}
.wc-canal svg {display:block;pointer-events:none;width:800px;height:560px}
.wc-canal text {font-family:inherit}
.wc-canal .wc-touch {position:absolute;z-index:1;top:71px;height:479px;width:154px;margin:0;padding:0;border:0;border-radius:0;background:none;color:inherit;font:inherit;box-shadow:none;outline:none;transform:none;cursor:pointer;pointer-events:none;touch-action:manipulation;appearance:none}
.wc-touch > .wc-water {display:block;position:absolute;left:0;top:0;width:100%;height:385px;pointer-events:auto}
.wc-touch > .wc-key {position:absolute;left:4px;right:4px;bottom:0;height:56px;display:flex;align-items:center;justify-content:center;gap:5px;border-radius:16px;box-sizing:border-box;border:2px solid #83e3d4;background:radial-gradient(ellipse 24px 9px at 50% 105%,transparent 69%,#73e0d541 75%,transparent 89%) 0 0/40px 8px,linear-gradient(#288e91,#16727b 35%,#125468 85%);box-shadow:0 4px 0 #04182b,0 2px 0 1px #568782,inset 0 2px 0 #acfff969,inset 0 -4px 0 #042b49a8,inset 0 0 0 3px #14606b;font-weight:700;text-shadow:0 2px 1px #044454;pointer-events:auto;transition:filter .14s,transform .14s}
.wc-key b {display:grid;place-items:center;border-radius:50%;width:35px;height:35px;background:linear-gradient(#fff4b4,#ffcb66);box-shadow:0 2px 0 #83512c,inset 0 0 0 2px #fff6dc,inset 0 0 0 3px #c78239;color:#5f3025;font-size:22px;text-shadow:none}
.wc-key strong {font-size:19px;color:#e8fff8;padding-left:9px;border-left:1px solid #b6ffe878}
.wc-key i {font:700 23px/1 Arial,sans-serif;color:#bffcf4}
.wc-key b+i {color:#ffe295;margin-right:3px}
.wc-touch:focus-visible .wc-key, .wc-touch:active .wc-key {border-color:var(--alt);filter:brightness(1.24)}
.wc-touch:active .wc-key {transform:translateY(3px)}
.wc-touch:disabled .wc-key,.wc-touch:disabled .wc-water {pointer-events:none;filter:saturate(.4)}
.wc-preview {opacity:0;transition:opacity .1s}
${repeat(4,i=>`.wc-canal:has(.wc-t${i}:focus-visible) .wc-p${i} {opacity:1}`)}
@media (hover:hover) {
  .wc-touch:hover .wc-water {background:linear-gradient(90deg,#61d5cd27,transparent 50%,#61d5cd27)}
  .wc-touch:hover .wc-key {border-color:var(--alt);filter:brightness(1.17);transform:translateY(-2px)}
  ${repeat(4,i=>`.wc-canal:has(.wc-t${i}:hover) .wc-p${i} {opacity:1}`)}
}
.wc-radiance {animation:wc-light 1.4s ease-in-out infinite alternate}
.wc-ripple,.wc-shimmer,.wc-bloom,.wc-petal {transform-box:fill-box;transform-origin:center}
.wc-float {animation:wc-sway 2s ease-in-out var(--phase) infinite alternate}
.wc-shimmer {animation:wc-reflect 1.6s ease-in-out infinite alternate}
.wc-ripple {animation:wc-wake 2s ease-out infinite}
.wc-drift {animation:wc-sail .35s ease-in-out both}
.wc-ring {animation:wc-ding .65s .26s ease-out both;transform-origin:0 -10px}
.wc-crash {animation:wc-crash .34s .24s ease-in-out both}
.wc-hit {animation:wc-hit .25s .27s backwards}
.wc-bloom {animation:wc-open .53s .25s both}
.wc-petal {animation:wc-scatter .7s ease-out both}
@keyframes wc-light {from{opacity:.57}to{opacity:1}}
@keyframes wc-sway {from{transform:translateY(-1.5px) rotate(-3deg)}to{transform:translateY(1px) rotate(3deg)}}
@keyframes wc-reflect {from{opacity:.92;transform:scaleX(.9)}to{opacity:.39;transform:scaleX(1.16)}}
@keyframes wc-wake {from{transform:scale(.83);opacity:.8}to{transform:scale(1.53);opacity:0}}
@keyframes wc-sail {0%{transform:translate(var(--dx),-19px)}52%{transform:translate(var(--bump),-19px)}100%{transform:translate(0,0)}}
@keyframes wc-ding {0%,100%{transform:rotate(0)}20%,60%{transform:rotate(-26deg)}40%,80%{transform:rotate(20deg)}}
@keyframes wc-crash {20%,60%{transform:translateX(-5px)}40%,80%{transform:translateX(5px)}}
@keyframes wc-hit {from{opacity:0;transform:scale(1.7)}}
@keyframes wc-open {0%{transform:scale(1)}65%{transform:scale(1.69)}100%{transform:scale(1.44)}}
@keyframes wc-scatter {from{opacity:0;transform:translateY(52px) rotate(-120deg) scale(.3)}to{opacity:.94;transform:translateY(0) rotate(35deg) scale(1)}}
@media(prefers-reduced-motion:reduce){.wc-canal * {animation:none;transition:none}}
</style>`;

const header = `${sky}
  ${use('paper',27,30,1.32)}
  <text x="53" y="43" fill="#fff6dc" font-size="32" font-weight="800" letter-spacing="4" style="font-family:STKaiti,KaiTi,serif">水巷花灯</text>
  <rect x="210" y="18" rx="6" width="55" height="30" fill="#ab4137" stroke="#ffbd71"/>
  <text x="237" y="39" fill="#fff6dc" font-size="17" text-anchor="middle" font-weight="700">`;

const dock = `<path fill="url(#wc-dock)" d="M0 456H800V560H0Z"/><path d="M0 456H800M92 489H708" stroke="#509f96"/>
  ${repeat(2,n=>`<g transform="translate(${n ? 800 : 0} 0) scale(${n ? -1 : 1} 1)">
    <path fill="url(#wc-tile)" stroke="#679999" stroke-width="2" d="M0 458Q30 483 90 467L74 485H0Z"/>
    <path d="M0 487H73" stroke="#743232" stroke-width="4"/>
    ${use('paper',52,515,1.33)}${use('paper',20,502,.68)}
    <path d="M96 473H172L183 477L193 473L183 469L172 473" stroke="#61d5cd" fill="#61d5cd" opacity=".72"/>
  </g>`)}`;

function hint(state: State, lost: boolean, won: boolean): string {
  if (won) return '四灯抵达河口，六桥金铃齐鸣';
  if (lost) return '撞上桥墩，四盏灯要同时对准金色桥洞';
  if (!state.row) return '点甲，甲灯向右，乙灯向左';
  const remaining = interval - state.row % interval;
  if (remaining === 1) return '下步过桥，四灯对准金色洞口，避开红叉';
  const tap = state.tap;
  const next = (tap + 1) % 4;
  const stopped = [tap,next].filter(i=>state.from[i] === state.lamps[i]);
  if (stopped.length) return `${stopped.map(i=>lanes[i]).join('、')}灯靠岸停住，仍向下漂一步`;
  if (remaining === interval) return `已过${'一二三四五六'[passed(state)-1]}桥，再漂三步到下一桥`;
  return `再漂 ${remaining} 步过桥，灯碰岸时不再横移`;
}

export function render(state: State): string {
  const count = passed(state);
  const lost = collision(state);
  const won = state.row === distance && !lost;
  const cleared = state.row > 0 && state.row % interval === 0 && !lost;
  const buttons = taps.map((id,i)=>{
    const next = (i+1)%4;
    const action = won || lost ? 'disabled' : `data-play="${id}"`;
    return `<button type="button" class="wc-touch wc-t${i}" ${action} style="left:${leftBank+span*i}px" aria-label="点${lanes[i]}巷，${lanes[i]}向右，${lanes[next]}向左">
      <span class="wc-water"></span><span class="wc-key"><b>${lanes[i]}</b><i>→</i><strong>${lanes[next]}</strong><i>←</i></span>
    </button>`;
  }).join('');
  return `<div class="wc-canal" tabindex="-1" ${state.row ? 'data-flight="350"' : ''} ${cleared ? `data-rings="${count}" data-chime="1"` : ''}>
    ${style}
    <svg viewBox="0 0 800 560" width="800" height="560" xmlns="http://www.w3.org/2000/svg" aria-label="水巷花灯 · ${state.canal.name}，四灯同行，穿过六桥">
      ${defs}${header}${state.canal.name}</text>
      <g font-weight="700" fill="#fff6dc" font-size="17">
        <text x="519" y="40">步数<tspan dx="9" fill="#ffcf6c" font-size="27">${state.row}</tspan><tspan dx="3" fill="#afddda">/ 18</tspan></text>
        <path d="M649 18V48" stroke="#3c7174"/>
        <text x="671" y="40">过桥<tspan dx="9" fill="#ffcf6c" font-size="27">${count}</tspan><tspan dx="3" fill="#afddda">/ 6</tspan></text>
      </g>
      ${banks}${river(state)}${dock}
      <text x="400" y="480" font-size="18" font-weight="700" text-anchor="middle" fill="${lost ? '#ff9285':'#fff2c3'}">${hint(state,lost,won)}</text>
    </svg>${buttons}
  </div>`;
}
