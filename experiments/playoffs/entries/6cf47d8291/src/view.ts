import { boat, count, illuminated, remaining, type State } from './core/game';
import { lantern, vessel } from './boat';
import { rackDefs, racks, sparks } from './racks';
import { scenery } from './scenery';
import { ladle, smith } from './smith';

function indicators(s: State) {
  const dots = s.route.map((_, i) => {
    const lit = !!(s.lights & (1 << i));
    const current = i === boat(s);
    const justLit = s.rang && i === Math.floor((s.step - 1) / 5);
    return `<g transform="translate(${275 + i * 50} 31)">
      <circle r="18" stroke="${current ? '#fff9e5' : '#585482'}" stroke-width="${current ? 3 : 1.5}" fill="#17132c"/>
      ${lit ? '<circle r="29" fill="url(#jly-glow)"/>' : ''}
      <path d="M-13 2Q0 7 13 2L8 9H-8Z" fill="${lit ? '#ffc25a' : '#7996cf'}"/>
      <path d="M0-12Q6-9 8 1H-8Q-6-9 0-12Z" fill="${lit ? '#fff1a0' : current ? '#e1e8ff' : '#555780'}"/>
      ${justLit ? '<circle data-chime class="jly-chime" r="20" stroke="#ffd166" stroke-width="3" fill="none"/>' : ''}
    </g>`;
  }).join('');
  return `<g fill="#fff4da" font-size="20" font-weight="700">
    <path d="M159 31H641" stroke="#665177" stroke-width="2"/>
    <path d="M159 31l5-4 5 4-5 4zM641 31l-5-4-5 4 5 4z" fill="#ffd166"/>
    <g transform="translate(39 28) scale(.8)" color="#ffce68"><use href="#jly-lantern"/></g>
    <text x="65" y="39">灯 <tspan font-size="28" fill="#ffd166">${count(s.lights)}</tspan> /5</text>
    ${dots}
    <g transform="translate(673 30) rotate(39)"><rect x="-4" y="-11" rx="2" width="8" height="29" fill="url(#jly-wood)"/><rect x="-15" y="-14" width="30" height="12" rx="3" fill="#ffb060"/><path d="M-11-14v12m21 0v-12" stroke="#bc5435" stroke-width="3"/></g>
    <text x="699" y="39">锤 <tspan font-size="28" fill="#ffd166">${remaining(s)}</tspan> /5</text>
  </g>`;
}

function guidance(s: State) {
  if (s.step === 30) return '';
  const tip = s.largest ? '两旗同淋，亮五船' : '扫到红苞击勺，空架可挂苞';
  return `<g fill="#fff4da" font-weight="700">
    <path fill="#15132f" opacity=".83" d="M0 404H288L323 452 288 504H0Z"/>
    <path fill="#ffba62" d="M24 418h4v23h-4z"/>
    <text x="38" y="437" font-size="20">${tip}</text>
    <rect x="26" y="455" width="70" height="30" rx="6" fill="#282445" stroke="#d6dafa" stroke-width="2"/>
    <path d="M77 467v6h12v-6" stroke="#d6dafa" stroke-width="2" fill="none"/>
    <text x="34" y="476" font-size="16">空格</text>
    <text x="105" y="477" font-size="17">或按铁勺 · 每圈一击</text>
    <path d="M27 543v-22l24 4-7 6 7 6-24-3" fill="#ff7044" stroke="#ffc987" stroke-width="2"/>
    <text x="61" y="539" font-size="17">本船</text>
    ${boat(s) < 5 ? '<path d="M119 543v-22l22 7-22 7" fill="none" stroke="#94caff" stroke-width="3"/><text x="151" y="539" font-size="17" fill="#a7ccff">下艘预告</text>' : ''}
  </g>`;
}

const style = `.jly,.jly *{box-sizing:border-box}
.jly{position:relative;width:800px;height:560px;overflow:hidden;background:#18152f;color:#fff4da;isolation:isolate;user-select:none}
.jly svg{display:block}.jly .jly-scene{pointer-events:none}
.jly .jly-rail{position:absolute;left:0;top:60px;overflow:visible}
.jly:not(.jly-end) .jly-rail,.jly button.jly-spoon{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.jly .jly-pointer,.jly .jly-live,.jly .jly-arc{opacity:0;pointer-events:none}
.jly [data-beat][data-now] .jly-pointer{opacity:1;filter:drop-shadow(0 0 6px #ffac29)}
.jly [data-beat][data-now] text{fill:#ffd166}
.jly .jly-arc{stroke:#fff1bd;stroke-width:3;stroke-dasharray:6 9;fill:none;animation:jly-aim .45s linear infinite}
.jly .jly-live{filter:drop-shadow(0 0 5px #f54)}
.jly .jly-post:focus-visible{outline:none}.jly .jly-post:focus-visible>rect{stroke:#fff4da;stroke-width:2;stroke-dasharray:6 5}
.jly .jly-spoon{position:absolute;left:350px;top:400px;width:100px;height:100px;border-radius:50%;padding:0;border:0;background:none;color:#fff6d4;font:900 26px/1 system-ui;transition:filter .15s}
.jly .jly-spoon span{position:absolute;display:grid;place-items:center;inset:0 0 5px;text-shadow:0 2px 2px #761d20,0 0 6px #7d1111}
.jly .jly-spoon .jly-rest{display:none}
.jly .jly-spoon:hover{filter:brightness(1.14)}.jly .jly-spoon:focus-visible{outline:4px solid #fff4da;outline-offset:3px}
.jly .jly-spoon:active{transform:scale(.95)}
.jly:has([data-rest]) .jly-spoon{filter:saturate(.25) brightness(.84);cursor:default}
.jly:has([data-rest]) .jly-go{display:none}.jly:has([data-rest]) .jly-spoon .jly-rest{display:grid;font-size:21px}
.jly .jly-rail[data-rest]{cursor:default}.jly [data-rest] [data-beat][data-now] .jly-pointer{filter:grayscale(.7)}
.jly:has([data-rest]) .jly-handle{transform:translate(12px,4px)}.jly .jly-handle{transition:transform .18s}
.jly .jly-ripples{animation:jly-reflect 3s ease-in-out infinite alternate}
.jly .jly-drift{animation:jly-rise 4s ease-in-out infinite alternate}
.jly .jly-embers path{animation:jly-cinders 1.7s ease-out infinite}
.jly .jly-hang{animation:jly-bud .38s cubic-bezier(.2,.8,.4,1.4) both}
.jly .jly-fan{animation:jly-rain .72s ease-out both}
.jly-end .jly-fan{animation:none}
.jly .jly-flash{animation:jly-flash .23s ease-out both}
.jly .jly-flight{stroke-dasharray:.14 1;animation:jly-flight .22s ease-out both}
.jly .jly-arrive{animation:jly-arrival .35s ease-out}
.jly .jly-chime{animation:jly-ringing .85s ease-out both}
.jly-hit .jly-mallet{transform-origin:678px 509px;animation:jly-strike .32s ease-out}
.jly .jly-outcome{position:absolute;left:286px;top:519px;width:228px;text-align:center;font-size:19px;font-weight:800;color:#ffd166;text-shadow:0 2px 3px #100c24;animation:jly-report .35s ease-out}
@keyframes jly-aim{to{stroke-dashoffset:15}}
@keyframes jly-reflect{to{transform:translateX(4px);opacity:.82}}
@keyframes jly-rise{to{transform:translate(5px,-11px)}}
@keyframes jly-cinders{0%{opacity:0}23%{opacity:1}to{opacity:0;transform:translate(7px,-62px)}}
@keyframes jly-bud{0%,28%{transform:scale(.25)}to{transform:scale(1)}}
@keyframes jly-rain{0%{opacity:0;transform:scale(.12)}18%{opacity:1;transform:scale(.94,.46)}64%{opacity:1;transform:scale(1,.92)}to{opacity:0;transform:translateY(20px) scale(1,1.08)}}
@keyframes jly-flash{from{transform:scale(.5)}to{transform:scale(1.25);opacity:0}}
@keyframes jly-flight{from{stroke-dashoffset:.14}to{stroke-dashoffset:-1}}
@keyframes jly-arrival{from{opacity:.6;transform:translateX(34px)}}
@keyframes jly-ringing{to{opacity:0;transform:scale(2.5)}}
@keyframes jly-strike{0%{transform:rotate(0)}23%{transform:rotate(-9deg)}to{transform:rotate(0)}}
@keyframes jly-report{from{opacity:.3;transform:translateY(7px)}}`;

export function render(state: State): string {
  const end = state.step === 30;
  const { css, arcs, clock } = racks(state);
  const size = count(state.burst);
  const result = !state.last ? ''
    : state.rang ? `第${Math.ceil(state.step / 5)}船亮灯 · ${size}架连爆`
    : size ? `${size}架${size === 1 ? '开花' : '连爆'}`
    : `第${state.last}架挂苞`;
  return `<div class="jly${end ? ' jly-end' : ''}${state.last ? ' jly-hit' : ''}">
  <style>${style}${css}</style>
  <svg class="jly-scene" width="800" height="560" viewBox="0 0 800 560" aria-hidden="true">
    ${scenery}${rackDefs}
    <defs><radialGradient id="jly-paper"><stop stop-color="${illuminated(state) ? '#fff5b7' : '#4a5480'}"/><stop offset="1" stop-color="${illuminated(state) ? '#ff5e21' : '#191734'}"/></radialGradient>${lantern}</defs>
    ${arcs}${sparks(state)}${vessel(state)}${smith}${indicators(state)}${guidance(state)}
  </svg>
  ${clock}
  ${end ? `<div class="jly-spoon">${ladle}</div>` : `<button type="button" class="jly-spoon" data-strike>${ladle}<span class="jly-go">击打</span><span class="jly-rest">等下圈</span></button>`}
  <div class="jly-outcome" aria-live="polite">${result}</div>
  </div>`;
}
