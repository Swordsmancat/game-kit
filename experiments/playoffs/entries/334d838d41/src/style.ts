export const styles = `
.playfield .pc-ocean {
  position:absolute; inset:0; overflow:hidden; width:800px; height:560px;
  font-family:system-ui,"Microsoft YaHei",sans-serif; font-weight:750;
  color:var(--ink); background:var(--bg); text-align:center; user-select:none;
}
.playfield .pc-ocean svg {
  display:block; text-anchor:middle; stroke-linejoin:round; stroke-linecap:round;
  font-weight:800; pointer-events:none;
}
.playfield .pc-ocean .pc-pick {
  position:absolute; display:block; top:203px; height:216px; color:inherit;
  border:none; border-radius:45px; background:none; padding:0; cursor:pointer;
  touch-action:manipulation; -webkit-tap-highlight-color:transparent;
}
.playfield .pc-pick svg {overflow:visible}
.playfield .pc-pick:focus-visible {outline:4px dashed #fff4b8;outline-offset:-2px}
.playfield .pc-outlined {stroke:#0c354b;stroke-width:5;paint-order:stroke fill}
.playfield .pc-ocean .pc-shell {transition:transform .14s ease-out}
@media (hover:hover) {
  .playfield .pc-pick:hover .pc-shell {transform:translateY(-6px)}
  .playfield .pc-pick:hover {filter:brightness(1.08)}
}
.playfield .pc-ocean .pc-pick:active .pc-shell {transform:translateY(3px) scale(.96)}
.playfield .pc-effects {position:absolute;inset:0;pointer-events:none}
.playfield .pc-info, .playfield .pc-receipt {
  position:absolute; left:0; width:800px; text-shadow:0 2px 3px #061e32;
}
.playfield .pc-info {top:479px; color:#c6eee9; font-size:18px; line-height:30px; font-weight:600}
.playfield .pc-info b, .playfield .pc-loss {color:#ffab99}
.playfield .pc-receipt {
  top:427px; height:44px; display:flex; justify-content:center; gap:38px;
  align-items:center; font-size:21px; color:var(--ink);
}
.playfield .pc-receipt::after, .playfield .pc-receipt::before {
  content:""; width:42px; height:9px; background:#61cfc0;
  clip-path:polygon(0 50%,82% 30%,88% 0,100% 50%,88% 100%,82% 70%);
}
.playfield .pc-receipt::after {transform:scaleX(-1)}
.playfield .pc-prize {color:#ffdf81; animation:pc-reward .38s ease-out}
.playfield .pc-bubbles {animation:pc-bubbles 5s ease-in-out infinite alternate}
.playfield .pc-glint {animation:pc-glint 2.2s ease-in-out infinite}
.playfield .pc-sway {animation:pc-sway 2.6s ease-in-out infinite alternate}
.playfield .pc-clap {animation:pc-clap .39s ease-in-out var(--pc-lag) both}
.playfield .pc-bloom {animation:pc-bloom .39s ease-out var(--pc-lag) both}
.playfield .pc-bite {animation:pc-bite .72s ease-out .27s both}
.playfield .pc-fly {animation:pc-fly .66s cubic-bezier(.38,.07,.62,.96) both}
.playfield .pc-swim {animation:pc-swim .5s ease-in-out .12s both}
.playfield .pc-score-hit {animation:pc-score .35s ease-out .5s}
@keyframes pc-reward {
  0% {transform:scale(.91)} 52% {transform:scale(1.08)} 100% {transform:scale(1)}
}
@keyframes pc-bubbles {
  from {transform:translateY(6px);opacity:.54} to {transform:translateY(-9px);opacity:.94}
}
@keyframes pc-glint {0%,100% {opacity:.2} 50% {opacity:1}}
@keyframes pc-sway {from {transform:rotate(-6deg)} to {transform:rotate(6deg)}}
@keyframes pc-clap {
  0% {transform:scaleY(.7)} 27% {transform:translateY(7px) scaleY(.13)}
  76% {transform:scaleY(1.065)} 100% {transform:scaleY(1)}
}
@keyframes pc-bloom {
  0%,22% {transform:translateY(10px) scale(.48)}
  70% {transform:translateY(-4px) scale(1.06)} 100% {transform:scale(1)}
}
@keyframes pc-bite {
  0% {opacity:0; transform:translateY(10px)} 20%,63% {opacity:1}
  100% {opacity:0;transform:translateY(-45px)}
}
@keyframes pc-swim {
  0% {transform:translateX(var(--pc-back))}
  27% {transform:translate(var(--pc-back),72px) scale(1.08,.9)}
  72% {transform:translateY(-6px)} 100% {transform:translateY(0)}
}
@keyframes pc-fly {
  0% {transform:scale(.96)} 30% {transform:translateY(-67px) scale(.87)}
  93% {opacity:1} 100% {transform:translate(var(--pc-x),var(--pc-y)) scale(.32);opacity:0}
}
@keyframes pc-score {
  0%,100% {transform:scale(1)} 50% {transform:scale(1.13,.91)}
}
@media (prefers-reduced-motion:reduce) {
  .playfield .pc-ocean * {animation:none!important;transition:none!important}
  .playfield .pc-ocean .pc-effects, .playfield .pc-ocean .pc-bite {display:none}
  .playfield .pc-ocean .pc-pick .pc-shell {transform:none}
}
`
