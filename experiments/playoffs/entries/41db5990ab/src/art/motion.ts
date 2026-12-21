import { stops } from '../core/river';

// Mouse previews cancel on leave. On touch screens :hover may never match.
function preview(hover: string) {
  const any = `.wh-board:has(button:active${hover})`;
  return `${any} .wh-advance {display:block}
${any} .wh-trail {display:none}
.wh-board:has(.wh-flow:active${hover}) .wh-flush {transform:translateY(4px)}
${stops.map((move, i) => {
    const press = `.wh-board:has(.wh-${move}:active${hover})`;
    return `${press} .wh-raft-${i} {transform:translateY(5px);filter:brightness(.93)}
${press} .wh-water-${i} {--rush:0}
${press} .wh-lane-${i} .wh-advance,${press} .wh-default-shadow {display:none}
${press} .wh-lane-${i} .wh-wait,${press} .wh-shadow-${i} {display:block}`;
  }).join('')}`;
}

export const motion = `<style>
.wh-board {
  --bg:#0d2840;--main:#61d5cd;--hot:#ff7162;--alt:#ffcf6c;--ink:#fff6dc;
  position:relative;width:800px;height:560px;overflow:hidden;background:var(--bg);
  user-select:none;isolation:isolate;touch-action:manipulation;
  font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-weight:800;
}
.wh-board svg {display:block;width:800px;height:560px;pointer-events:none;text-anchor:middle}
.wh-board button {
  display:block;position:absolute;margin:0;padding:0;appearance:none;border:0;
  background:transparent;box-shadow:none;cursor:pointer;outline-offset:1px;
  border-radius:13px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;
}
.wh-board button:focus-visible {outline:3px solid var(--ink)}
.wh-board .wh-stream {animation:wh-current 3.8s linear infinite;opacity:var(--rush,.48)}
.wh-board .wh-drop {animation:wh-drip 3.1s ease-in infinite}
.wh-board .wh-rain {transform-box:fill-box;transform-origin:center;animation:wh-rain 2.6s ease-out infinite}
.wh-board .wh-flame {transform-origin:0px -4px;animation:wh-wick 1.7s ease-in-out infinite alternate}
.wh-board .wh-reflection {animation:wh-reflect 1.9s ease-in-out infinite alternate}
.wh-board .wh-hint {animation:wh-dash 1.7s linear infinite}
.wh-board .wh-raft,.wh-board .wh-flush {transition:filter .12s,transform .09s}
.wh-board .wh-stop-shadow {display:none}
.wh-board .wh-advance,.wh-board .wh-wait {display:none}
.wh-board .wh-moved {animation:wh-slide .46s cubic-bezier(.27,.05,.32,1) both}
.wh-board .wh-was-held {animation:wh-dip .5s}
.wh-board .wh-leaving {animation:wh-lift .45s both}
.wh-board .wh-crossing {animation:wh-crossing .5s ease-in-out both}
.wh-board .wh-crashed {animation:wh-crashed .46s ease-in-out both}
.wh-board .wh-after {animation:wh-reveal .12s .38s backwards}
.wh-board .wh-flash {animation:wh-flash .54s .36s ease-out backwards}
.wh-board .wh-trail {animation:wh-trail .36s backwards}
.wh-board .wh-final {animation:wh-final 1.5s .48s ease-in-out infinite alternate}
.wh-board .wh-ring {animation:wh-ring 1.4s ease-in-out infinite alternate}
@media (hover:hover) {
.wh-board:has(.wh-flow:hover) .wh-flush {filter:brightness(1.12)}
${stops.map((move, i) => `.wh-board:has(.wh-${move}:hover) .wh-raft-${i} {filter:brightness(1.12)}`).join('')}
${preview(':hover')}
}
@media (hover:none) {${preview('')}}
@keyframes wh-current {to{stroke-dashoffset:-76}}
@keyframes wh-drip {0%,68%{transform:translateY(0);opacity:0}74%{opacity:1}95%,100%{transform:translateY(78px);opacity:0}}
@keyframes wh-rain {0%{transform:scale(.3);opacity:0}22%{opacity:1}100%{transform:scale(1.3);opacity:0}}
@keyframes wh-wick {0%{transform:rotate(-4deg) scaleY(.96)}65%{transform:rotate(3deg)}100%{transform:scaleY(1.03)}}
@keyframes wh-reflect {from{opacity:.58}to{opacity:1;transform:translateY(1px)}}
@keyframes wh-dash {to{stroke-dashoffset:-22}}
@keyframes wh-slide {0%,7%{transform:translateY(-51px)}87%{transform:translateY(1px)}100%{transform:translateY(0)}}
@keyframes wh-dip {0%,100%{transform:translateY(0)}14%,72%{transform:translateY(5px)}}
@keyframes wh-lift {0%,45%{opacity:1}100%{opacity:0;transform:translateY(-30px)}}
@keyframes wh-crossing {
  0%{transform:translate(var(--from),342px)}
  28%{transform:translate(var(--bend),377px)}
  42%{transform:translate(400px,394px) scale(.8);opacity:1}
  48%{transform:translate(400px,403px) scale(.65);opacity:0}
  56%{transform:translate(400px,440px) scale(.72);opacity:0}
  64%{transform:translate(400px,456px) scale(.84);opacity:1}
  96%{transform:translate(var(--dest),512px)}
  100%{transform:translate(var(--dest),510px)}
}
@keyframes wh-crashed {
  0%{transform:translate(var(--from),342px)}
  35%{transform:translate(var(--bend),377px)}
  65%{transform:translate(400px,434px) scale(.85)}
  84%{transform:translate(var(--dest),427px) rotate(var(--tilt))}
  100%{transform:translate(var(--dest),435px) rotate(var(--tilt))}
}
@keyframes wh-reveal {from{opacity:0}}
@keyframes wh-flash {0%{opacity:0;transform:scale(.5)}20%{opacity:1}100%{opacity:0;transform:scale(1.3)}}
@keyframes wh-trail {from{opacity:1}to{opacity:.46}}
@keyframes wh-final {from{opacity:.55}to{opacity:1;transform:scale(1.24)}}
@keyframes wh-ring {from{stroke-opacity:.65}to{stroke-opacity:1}}
</style>`;
