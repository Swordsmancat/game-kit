const selection = Array.from({ length: 7 }, (_, id) => {
  const root = `.playfield .cc-scene:has(.cc-act-${id}:enabled:is(:hover,:focus-visible))`
  return `${root} .cc-hint-${id}{opacity:1}
    ${root} .cc-world-${id}{transform:scale(1.09);filter:brightness(1.17)}
    ${root} .cc-ghost-${id}{opacity:1;transform:scale(1.24);filter:brightness(1.18)}
    ${root} .cc-key.cc-act-${id}{border-color:var(--fruit);background:#384b75}`
}).join('')

export const styles = `
.playfield .cc-scene {
  position:absolute; inset:0; width:800px; height:560px; overflow:hidden;
  background:radial-gradient(ellipse at 20% 10%, #202c50 0%, transparent 48%),
    radial-gradient(ellipse at 48% 85%, #212844 0%, transparent 42%), var(--bg);
  color:var(--ink); font-variant-numeric:tabular-nums; white-space:nowrap;
  font-family:system-ui,"Microsoft YaHei",sans-serif; user-select:none;
}
.playfield .cc-scene svg {display:block;pointer-events:none}
.playfield .cc-scene button {touch-action:manipulation;cursor:pointer}
.playfield .cc-scene button:disabled {cursor:default}
.playfield .cc-scene button:focus-visible {outline:3px solid var(--ink);outline-offset:2px}
.playfield .cc-sky {position:absolute;left:0;top:0}
.playfield .cc-spot {position:absolute;width:54px;height:54px;border-radius:12px}
.playfield .cc-list {
  position:absolute;left:36px;top:7px;width:504px;height:47px;
  display:grid;grid-template-columns:78px repeat(4,1fr);gap:6px;align-items:center;
}
.playfield .cc-total {font-size:17px;font-weight:700;line-height:1.15;text-align:center}
.playfield .cc-total strong {display:block;font-size:21px;letter-spacing:1px;color:var(--main)}
.playfield .cc-tag {
  position:relative;display:flex;align-items:center;justify-content:center;gap:3px;
  height:42px;border-radius:7px;border:1.5px solid #4c567a;background:#263353;
  color:var(--fruit);font-size:17px;font-weight:700;box-shadow:0 2px 0 #0c1631;
}
.playfield .cc-tag::before,.playfield .cc-tag::after {
  position:absolute;top:15px;width:6px;height:9px;background:#192543;content:"";border-radius:50%;
}
.playfield .cc-tag::before {left:-4px}
.playfield .cc-tag::after {right:-4px}
.playfield .cc-selected {
  background:#493449;border:2px solid var(--hot);color:var(--ink);box-shadow:0 0 12px #ffaf592a;
}
.playfield .cc-sent {border-color:#578c85;background:#214252;color:#97efbf}
.playfield .cc-rail {
  position:absolute;top:0;right:0;bottom:0;width:224px;padding:0 12px;
  background:linear-gradient(140deg,#222f52,#161d38 68%,#202446);
  border-left:1px solid #415072;box-shadow:-5px 0 18px #080d222e;
}
.playfield .cc-head {
  height:48px;display:flex;align-items:center;justify-content:space-between;
  padding:0 7px;color:#c5d1ea;font-size:17px;
}
.playfield .cc-head b {font-size:20px;letter-spacing:1px;color:var(--ink)}
.playfield .cc-keys {display:grid;gap:7px}
.playfield .cc-key {
  position:relative;height:52px;padding:0 8px 0 5px;display:grid;
  grid-template-columns:40px auto 1fr;gap:3px;align-items:center;text-align:left;
  font-weight:700;font-size:19px;line-height:1.15;color:var(--ink);
  background:linear-gradient(106deg,#34446b,#283655);
  border:1.5px solid #536788;border-radius:13px 11px 14px 10px;
  box-shadow:inset 0 1px 0 #ffffff15,0 3px 0 #0c1430;
  transition:transform .12s,background-color .15s,border-color .15s;
}
.playfield .cc-key:last-child {background:#233a57;border-color:#457088;color:#c7f8ff}
.playfield .cc-pos {justify-self:end;color:var(--fruit);font:700 18px/1.1 Consolas,monospace}
.playfield .cc-target {border:2px solid var(--hot);background:linear-gradient(110deg,#5a3e4d,#39334f)}
.playfield .cc-last::after {
  position:absolute;content:"";width:4px;height:18px;border-radius:3px;left:-7px;
  top:15px;background:var(--fruit);
}
.playfield .cc-key:disabled {opacity:.47;filter:saturate(.55);box-shadow:none}
.playfield .cc-key:disabled .cc-pos {text-decoration:line-through}
.playfield .cc-key:enabled:active,.playfield .cc-undo:enabled:active,.playfield .cc-finish:active {
  transform:translateY(2px);box-shadow:none;
}
.playfield .cc-note {
  margin:14px 0 0;text-align:center;font-weight:500;font-size:17px;
  line-height:1.5;color:#cad6ed;
}
.playfield .cc-note b {color:var(--main);font-size:18px}
.playfield .cc-precise {font-weight:700;color:#ffd2a1}
.playfield .cc-status {
  position:absolute;top:482px;left:24px;width:528px;height:28px;text-align:center;
  line-height:28px;font-size:18px;font-weight:600;color:var(--ink);
  animation:cc-status-in .25s ease-out both;
}
.playfield .cc-status b {color:var(--hot)}
.playfield .cc-instruments {
  position:absolute;left:36px;bottom:5px;width:504px;height:45px;
  display:grid;grid-template-columns:147px 1fr 133px;align-items:center;gap:15px;
}
.playfield .cc-chances {font-size:17px;color:#ccdaf1;line-height:27px;text-align:center}
.playfield .cc-chances strong {font-size:23px;color:var(--main)}
.playfield .cc-pips {display:flex;justify-content:center;gap:3px;margin:3px 0 4px}
.playfield .cc-pips i {width:7px;height:7px;transform:skew(-15deg);background:#394564;border-radius:1.5px}
.playfield .cc-pips .cc-live {background:var(--main)}
.playfield .cc-low strong {color:var(--hot)}
.playfield .cc-low .cc-live {background:var(--hot)}
.playfield .cc-speed {font-size:18px;text-align:center;color:#cedbf2;border-left:1px solid #475677}
.playfield .cc-speed strong {font:700 22px/1.2 Consolas,monospace;color:var(--ink)}
.playfield .cc-undo,.playfield .cc-finish {
  display:flex;align-items:center;justify-content:center;gap:6px;
  border:1.5px solid #9877c2;border-radius:14px;color:var(--alt);background:#342e55;
  height:44px;font-size:18px;font-weight:700;box-shadow:0 2px 0 #101029;
}
.playfield .cc-undo strong {font-size:21px}
.playfield .cc-undo:disabled {opacity:.6}
.playfield .cc-undo:enabled:hover {background:#4e3e75;color:#f5eaff}
.playfield .cc-finish {border-color:#ffac67;color:#ffce97;background:#4d3547}
.playfield .cc-finish:hover {background:#683f4c}
.playfield .cc-world,.playfield .cc-ghost {transition:transform .17s,opacity .17s;transform-origin:0 0}
.playfield .cc-ghost {opacity:.72}
.playfield .cc-hint {opacity:0;transition:opacity .14s}
${selection}
.playfield .cc-goal {animation:cc-goal 9s linear infinite;transform-origin:0 0}
.playfield .cc-beacon {animation:cc-point 1.3s ease-in-out infinite}
.playfield .cc-star {animation:cc-shine 4s ease-in-out infinite alternate;opacity:.5}
.playfield .cc-wave {opacity:0;animation:cc-wave .48s ease-out both}
.playfield .cc-late {animation-delay:.1s}
.playfield .cc-flight {animation:cc-fly .47s linear both}
.playfield .cc-flight .cc-bend {animation:cc-bend .47s both}
.playfield .cc-post {opacity:0;animation:cc-post .9s ease-out both}
.playfield .cc-parcel {opacity:0;animation:cc-drop .83s ease-in-out both}
@keyframes cc-goal {to{transform:rotate(360deg)}}
@keyframes cc-point {50%{transform:translateY(4px)}}
@keyframes cc-shine {from{opacity:.12}to{opacity:.6}}
@keyframes cc-status-in {from{opacity:.3;transform:translateY(3px)}to{opacity:1;transform:none}}
@keyframes cc-wave {from{opacity:1;transform:scale(.75)}to{opacity:0;transform:scale(3.2)}}
@keyframes cc-fly {
  from{transform:translate(var(--dx),var(--dy))}
  to{transform:translate(0,0)}
}
@keyframes cc-bend {
  0%{transform:translate(0,0) rotate(-9deg);animation-timing-function:ease-out}
  50%{transform:translate(var(--bend-x),var(--bend-y)) rotate(4deg);animation-timing-function:ease-in}
  100%{transform:translate(0,0) rotate(0deg)}
}
@keyframes cc-post {
  0%,26%{transform:scale(.2);opacity:0} 48%,83%{transform:scale(1);opacity:1}
  100%{transform:scale(.75);opacity:0}
}
@keyframes cc-drop {
  0%,39%{transform:translate(-9px,3px) scale(.4);opacity:0}
  55%{transform:translate(-10px,-16px) rotate(-13deg);opacity:1}
  72%{transform:translate(1px,-15px) rotate(12deg);opacity:1}
  90%,100%{transform:translate(10px,-1px) scale(.2);opacity:0}
}
@media(prefers-reduced-motion:reduce) {
  .playfield .cc-scene * {animation:none!important;transition:none!important}
}
`
