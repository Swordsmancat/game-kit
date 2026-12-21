import { directions, push } from './core/game';

const aiming = directions.map(d => {
  const held = `.playfield[data-aim="${d}"] .kt-game`;
  const free = `.playfield:not([data-aim]) .kt-game:has(.kt-${d}:enabled`;
  const { x, y } = push[d];
  const rules = (root: string) => `
    ${root} .kt-main {display:none}
    ${root} .kt-inertia {opacity:.22}
    ${root} .kt-show-${d} {display:inline}
    ${root} .kt-wings {transform:translate(${x * 2}px,${y * 2}px) scale(${x ? 1.16 : 1},${y ? 1.16 : 1})}
    ${root} .kt-${d} {background:#ffd766;box-shadow:0 2px #b56131,inset 0 3px #fff2b1;transform:translateY(4px);animation:none}
  `;
  return `${rules(`:is(${held},${free}:active))`)}@media (hover:hover){${rules(`${free}:hover)`)}}`;
}).join('');

export const style = `
.kt-game,.kt-game *{box-sizing:border-box}
.kt-game{position:absolute;inset:0;width:800px;height:560px;overflow:hidden;color:#fff6df;background:#14304b;user-select:none;touch-action:none;font:18px/1.35 system-ui,"Microsoft YaHei",sans-serif}
.kt-world{position:absolute;inset:0;display:block;width:800px;height:560px;pointer-events:none}
.kt-caption{position:absolute;left:33px;top:474px;width:350px;text-align:left;font-size:23px;font-weight:850;letter-spacing:.6px;color:#ffd766;white-space:nowrap}
.kt-caption small{display:block;color:#fff6df;font-size:16px;font-weight:550;letter-spacing:0;margin-top:7px}
.kt-keys{position:absolute;left:402px;top:475px;display:flex;gap:12px}
.kt-game .kt-key{appearance:none;display:grid;place-items:center;width:84px;height:60px;padding:0;cursor:pointer;touch-action:none;border-radius:18px;border:2px solid #092339;background:#fff6df;color:#14304b;box-shadow:0 6px #75aaba,inset 0 4px #fff;transition:background .08s,transform .08s,box-shadow .08s}
.kt-game .kt-first{background:#ffd766;box-shadow:0 6px #bc6336,inset 0 4px #fff0ae}
.kt-game .kt-first svg{animation:kt-beat 1.35s ease-in-out infinite}
.kt-game .kt-key:disabled{opacity:.54;cursor:default}
.kt-game .kt-key:focus-visible{outline:3px solid #5ed5dc;outline-offset:5px}
.kt-game .kt-preview{display:none}
.kt-inertia{transition:opacity .08s}
.kt-wings{transition:transform .1s}
.kt-bird{filter:drop-shadow(-2px 3px 1px #16436266)}
.kt-beacon{transform-origin:0 0;animation:kt-spin 11s linear infinite}
.kt-push{animation:kt-nudge 1.15s ease-in-out infinite}
.kt-glide{animation:kt-launch .35s cubic-bezier(.25,.46,.5,1) both}
.kt-glide .kt-ribbon{animation:kt-tug .35s ease-out both}
.kt-new{animation:kt-arrive .22s .21s both}
.kt-burst{animation:kt-pop .39s var(--kt-delay) ease-out both}
.kt-caught{animation:kt-disappear .13s var(--kt-delay) both}
.kt-slip{animation:kt-fade .48s ease-out both}
.kt-wind{animation:kt-echo 1.3s both}
@keyframes kt-launch{from{transform:translate(var(--kt-x),var(--kt-y))}to{transform:translate(0,0)}}
@keyframes kt-tug{0%{transform:scale(.73,.7)}56%{transform:scale(1.12,.85)}100%{transform:scale(1)}}
@keyframes kt-arrive{from{opacity:0;transform:scale(.35)}to{opacity:1;transform:scale(1)}}
@keyframes kt-pop{0%{opacity:0;transform:scale(.35)}15%{opacity:1}100%{opacity:0;transform:scale(1.35)}}
@keyframes kt-disappear{from{opacity:1}to{opacity:0}}
@keyframes kt-fade{0%,22%{opacity:0}50%{opacity:.92}100%{opacity:0}}
@keyframes kt-echo{0%,18%,100%{opacity:0}24%,66%{opacity:1}}
@keyframes kt-nudge{50%{transform:translateY(-3px)}}
@keyframes kt-beat{50%{transform:scale(1.13)}}
@keyframes kt-spin{to{transform:rotate(360deg)}}
${aiming}
@media(prefers-reduced-motion:reduce){.kt-game *{animation-duration:1ms!important;animation-delay:0ms!important;animation-iteration-count:1!important;transition:none!important}}
`;
