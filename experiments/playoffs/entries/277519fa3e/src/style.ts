export const style = `<style>
.playfield .cd-world { position:absolute; inset:0; overflow:hidden; color:var(--ink); background:var(--bg); font-variant-numeric:tabular-nums }
.playfield .cd-world svg { display:block; overflow:visible }
.playfield .cd-world .cd-canvas { position:absolute; inset:0; width:800px; height:560px; overflow:hidden; pointer-events:none }
.playfield .cd-heading { position:absolute; inset:0 0 auto; height:68px; display:flex; align-items:center; justify-content:space-between; padding:0 25px; font-weight:750 }
.playfield .cd-leg, .playfield .cd-steps { display:flex; align-items:center; gap:10px; font-size:20px; width:180px }
.playfield .cd-steps { justify-content:flex-end; gap:6px }
.playfield .cd-steps b { font-size:31px; line-height:1.1; color:var(--main) }
.playfield .cd-steps.cd-low b { color:var(--hot) }
.playfield .cd-headline { font-size:23px; letter-spacing:1px; text-shadow:0 3px #0b1028 }
.playfield .cd-leg strong { font-size:25px; color:var(--alt) }
.playfield .cd-leg span { white-space:nowrap }
.playfield .cd-leg small { font-size:18px; color:#cdc8e6 }
.playfield .cd-explain { position:absolute; left:28px; top:479px; width:388px }
.playfield .cd-explain b { display:block; color:var(--ink); font-weight:800; font-size:21px; white-space:nowrap; line-height:31px }
.playfield .cd-explain em { font-style:normal; color:var(--alt) }
.playfield .cd-explain p { margin:5px 0 0; font-size:17px; color:#ced6f1; white-space:nowrap }
.playfield .cd-readout { position:absolute; top:479px; left:420px; display:grid; gap:6px }
.playfield .cd-label { display:flex; align-items:center; gap:7px; font-size:17px; font-weight:750; white-space:nowrap; line-height:27px }
.playfield .cd-label b { color:var(--ink); margin-left:4px; font-size:18px }
.playfield .cd-label .cd-danger { color:#ff9299 }
.playfield .cd-label .cd-fit { color:#b6ffce }
.playfield .cd-world .cd-go { display:flex; align-items:center; justify-content:center; gap:10px; width:186px; height:60px; position:absolute; right:24px; bottom:23px; background:#ffad6b; border-radius:30px 18px 30px 18px; color:#201a3a; box-shadow:inset 0 4px #ffdc98,0 6px #a95344,0 10px #0b1329; font-size:23px; font-weight:900; letter-spacing:1px; transition:transform .14s ease }
.playfield .cd-world .cd-go.cd-ready { background:#94f8ef; box-shadow:inset 0 4px #efffd7,0 6px #328697,0 10px #0b1329,0 0 29px #65ddf53d }
.playfield .cd-world .cd-go:hover { transform:translateY(-2px); filter:brightness(1.08) }
.playfield .cd-world .cd-go:active { transform:translateY(4px) }
.playfield .cd-world .cd-slot { position:absolute; transform:translate(-50%,-50%); width:46px; height:46px; border-radius:50%; display:grid; place-items:center; color:#f4e4ff; background:transparent; touch-action:manipulation }
.playfield .cd-world .cd-slot.cd-wide { width:60px; height:60px }
.playfield .cd-slot span { display:block; width:26px; height:26px; background:#372e5c; border-radius:50%; transition:transform .15s ease,background .15s ease }
.playfield .cd-world .cd-slot:hover span, .playfield .cd-world .cd-slot:focus-visible span { transform:scale(1.32); background:#d7bdff; color:#211434; box-shadow:0 0 21px #c797fa }
.playfield .cd-world .cd-slot:active span { transform:scale(.94) }
.playfield .cd-world button:focus-visible { outline:3px solid #ffed9e; outline-offset:3px }
.playfield .cd-world .cd-threads { animation:cd277-flow 2.2s linear infinite }
.playfield .cd-world .cd-jet { transform-origin:-20px 0; animation:cd277-flicker .45s ease-in-out infinite alternate }
.playfield .cd-world .cd-shift { animation:cd277-drag .26s cubic-bezier(.24,.8,.34,1.13) both }
.playfield .cd-world .cd-beacon { animation:cd277-blink .72s ease-in-out infinite alternate }
.playfield .cd-world .cd-pod-return { animation:cd277-reload 1.15s both }
.playfield .cd-world .cd-pod-received { opacity:0 }
.playfield .cd-world .cd-flying { offset-anchor:0 0; offset-rotate:auto; transform-box:view-box }
.playfield .cd-world .cd-return { animation:cd277-back 1.15s both }
.playfield .cd-world .cd-received { animation:cd277-arrival .68s ease-in-out both }
.playfield .cd-world .cd-clasp { animation:cd277-bite .21s .63s ease-out both }
.playfield .cd-world .cd-pop { animation:cd277-stamp .34s .62s ease-out both }
.playfield .cd-world .cd-last { animation:cd277-away 1.1s ease-in both; pointer-events:none }
.playfield .cd-world .cd-then { animation:cd277-next 1.1s ease-out both }
@keyframes cd277-flow { to { stroke-dashoffset:-105 } }
@keyframes cd277-flicker { from { transform:scaleX(.78) } to { transform:scaleX(1.04) } }
@keyframes cd277-drag { from { transform:translateY(var(--slide)) } to { transform:translateY(0) } }
@keyframes cd277-blink { from { opacity:.45 } to { opacity:1 } }
@keyframes cd277-reload { 0%,94% { opacity:0 } 100% { opacity:1 } }
@keyframes cd277-back { 0% { offset-distance:0%; opacity:1 } 47%,61% { offset-distance:100%; opacity:1 } 94% { opacity:.8 } 100% { offset-distance:0%; opacity:0 } }
@keyframes cd277-arrival { from { offset-distance:0% } to { offset-distance:100% } }
@keyframes cd277-bite { 0% { transform:translateY(0) } 55% { transform:translateY(-6px) } 100% { transform:translateY(-3px) } }
@keyframes cd277-stamp { 0% { opacity:0; transform:scale(.38) } 32% { opacity:1 } 100% { opacity:0; transform:scale(1.3) } }
@keyframes cd277-away { 0%,78% { opacity:1 } 100% { opacity:0; transform:translateX(-45px) } }
@keyframes cd277-next { 0%,73% { opacity:0; visibility:hidden } 74% { visibility:visible; opacity:0 } 100% { opacity:1 } }
@media (prefers-reduced-motion:reduce) {
  .playfield .cd-world *, .playfield .cd-world *::before, .playfield .cd-world *::after { animation:none !important; transition:none !important }
  .playfield .cd-world .cd-last, .playfield .cd-world .cd-flying, .playfield .cd-world .cd-pop { display:none }
  .playfield .cd-world .cd-pod-received { opacity:1 }
}
</style>`
