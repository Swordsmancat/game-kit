export const style = `
.playfield .u75-stage {
  position:absolute; inset:0; isolation:isolate; width:800px; height:560px; overflow:hidden;
  color:var(--ink); background:var(--bg); font-weight:650; font-variant-numeric:tabular-nums;
  user-select:none; text-shadow:0 2px 2px #021926;
}
.playfield .u75-layer { position:absolute; left:0; top:0; pointer-events:none }
.playfield .u75-round,.playfield .u75-score,.playfield .u75-rule {
  position:absolute; top:10px; height:56px; text-align:center; white-space:nowrap;
}
.playfield .u75-round { left:12px; width:153px; display:flex; align-items:center; gap:6px; font-size:18px }
.playfield .u75-round b,.playfield .u75-score strong { font-size:29px; color:#ffdc82; line-height:1.05 }
.playfield .u75-knots { display:flex; justify-content:space-between; margin:7px 2px 2px }
.playfield .u75-knots i { border:1px solid #539d9e; border-radius:50%; width:10px; height:10px }
.playfield .u75-knots .u75-saved { background:var(--main); border-color:#c4fff1 }
.playfield .u75-knots .u75-lost { background:var(--hot); border-color:#ffb4ad }
.playfield .u75-knots .u75-now { background:#ffdc82; border-color:white; box-shadow:0 0 7px #ffbe47 }
.playfield .u75-score { left:166px; width:185px; border-inline:1px solid #498182; font-size:19px }
.playfield .u75-score strong { color:var(--main) }
.playfield .u75-tiers { display:flex; justify-content:center; gap:11px; font-size:16px; margin-top:3px; color:#ffc19c }
.playfield .u75-tiers span:nth-child(2) { color:#d4ebfb }
.playfield .u75-tiers span:last-child { color:#ffdc82 }
.playfield .u75-rule { left:353px; width:130px; font-size:19px; padding-top:3px }
.playfield .u75-rule span { display:block; color:var(--hot); font-size:17px; margin-top:2px }
.playfield .u75-danger { filter:drop-shadow(0 0 3px #fb4a55a6) }
.playfield .u75-flip { animation:u75-flip .46s ease-out both; transform-box:fill-box; transform-origin:center }
.playfield .u75-pick {
  display:block; position:absolute; width:112px; height:128px; border-radius:30px;
  touch-action:manipulation; transition:filter .14s ease; -webkit-tap-highlight-color:transparent;
}
.playfield .u75-pick svg { display:block; pointer-events:none; overflow:visible }
.playfield .u75-awake { filter:drop-shadow(0 3px 3px #003147) drop-shadow(0 0 5px #ffffdc); animation:u75-open .34s ease-out; transform-origin:0px 18px }
.playfield .u75-close { animation:u75-shut .27s ease-in }
.playfield .u75-pick:focus-visible,.playfield .u75-reel:focus-visible { outline:3px solid white; outline-offset:2px }
.playfield .u75-pick:hover,.playfield .u75-pick:focus-visible { filter:brightness(1.12) drop-shadow(0 0 7px #fff9ce) }
.playfield .u75-pick:active,.playfield .u75-reel:active:not(:disabled) { transform:translateY(2px) }
.playfield .u75-odds {
  height:34px; margin:0 2px; display:flex; align-items:center; justify-content:center; gap:7px;
  font-size:16px; line-height:1; color:#fff9e3; background:linear-gradient(#1a5160,#09283b);
  border-radius:17px; border:2px solid #ffefb1; box-shadow:0 3px 0 #052d3a,0 0 8px #97fceb9e;
}
.playfield .u75-odds strong { font-size:21px; color:#ffdd70; font-weight:850 }
.playfield .u75-odds span { padding-left:6px; border-left:1px solid #699fac; line-height:18px }
.playfield .u75-report {
  position:absolute; left:0; right:0; height:42px; top:393px; font-size:20px;
  line-height:42px; text-align:center; background:linear-gradient(90deg,transparent,#062636dd 14%,#042737f2 50%,#062636dd 86%,transparent);
  pointer-events:none; animation:u75-report .3s ease-out;
}
.playfield .u75-report::before,.playfield .u75-report::after { content:''; display:inline-block; margin:0 17px 3px; width:7px; height:7px; background:#ffdb7c; transform:rotate(45deg) }
.playfield .u75-report b { color:#ffac9d }
.playfield .u75-report strong { color:var(--main) }
.playfield .u75-foot { position:absolute; left:0; top:452px; width:800px; height:108px }
.playfield .u75-foot svg { display:block; pointer-events:none }
.playfield .u75-values { display:flex; align-items:center; justify-content:space-between; margin-left:24px; height:47px; width:482px; font-size:20px }
.playfield .u75-values b { font-size:28px; line-height:34px; color:#ffe6a2; min-width:27px; text-align:center }
.playfield .u75-values i { font-size:23px; font-style:normal; color:var(--main); padding:0 2px }
.playfield .u75-values span { border-left:1px solid #699096; color:var(--hot); padding-left:16px; font-size:18px }
.playfield .u75-reel {
  position:absolute; top:10px; left:535px; width:242px; height:74px;
  display:flex; align-items:center; justify-content:center; gap:8px;
  touch-action:manipulation; color:#552c1c; font-size:24px; font-weight:850;
  border:2px solid #fff8c3; border-radius:40px; text-shadow:0 1px #fff4bc;
  background:linear-gradient(180deg,#fff5ab 0%,#ffde7f 38%,#ffbb47 78%,#ffe376);
  box-shadow:inset 0 0 0 3px #bb712a,inset 0 0 0 5px #ffe58b,0 5px 0 #874520,0 7px 12px #031c29;
}
.playfield .u75-reel svg { position:absolute; top:12px; left:12px }
.playfield .u75-reel b { font-size:34px; margin-left:5px; line-height:1; color:#78351e }
.playfield .u75-reel:disabled { cursor:default; filter:saturate(.48) brightness(.84) }
.playfield .u75-reel:not(:disabled):hover { filter:brightness(1.12) }
.playfield .u75-wink { animation:u75-wink 1.5s ease-in-out 3; transform-origin:center; transform-box:fill-box }
.playfield .u75-wink:last-child { animation-delay:-.6s }
.playfield .u75-line { animation:u75-sway 2.6s ease-in-out 4 }
.playfield .u75-swell { animation:u75-swell .48s ease-out }
.playfield .u75-trace { pointer-events:none; animation:u75-vanish 1.04s ease-in forwards }
.playfield .u75-flare { stroke-dasharray:1; animation:u75-flare .44s ease-out both; filter:drop-shadow(0 0 7px #ff492a) }
.playfield .u75-slam { animation:u75-shut .22s ease-in both; filter:drop-shadow(0 0 7px #ff634c) }
.playfield .u75-drop { animation:u75-fall .74s ease-in forwards }
.playfield .u75-store { animation:u75-bank .64s ease-in-out forwards }
.playfield .u75-catch { animation:u75-catch .58s ease-in forwards }
@keyframes u75-report { from { transform:translateY(4px); opacity:.68 } to { transform:translateY(0); opacity:1 } }
@keyframes u75-flip { from { transform:scaleX(.1) } 70% { transform:scaleX(1.07) } to { transform:scaleX(1) } }
@keyframes u75-open { from { transform:scaleY(.53) } 72% { transform:scaleY(1.06) } to { transform:scaleY(1) } }
@keyframes u75-shut { from { transform:scaleY(1.22) } 60% { transform:scaleY(.72) } to { transform:scaleY(1) } }
@keyframes u75-sway { 0%,100% { transform:translateY(0) } 50% { transform:translateY(2.4px) } }
@keyframes u75-wink { 0%,100% { transform:scale(1) } 50% { transform:scale(.42); opacity:.6 } }
@keyframes u75-swell { 0% { transform:scale(.48) } 66% { transform:scale(1.26) } 100% { transform:scale(1) } }
@keyframes u75-vanish { 0%,43% { opacity:1 } 100% { opacity:0; visibility:hidden } }
@keyframes u75-flare { from { stroke-dashoffset:-1 } to { stroke-dashoffset:0 } }
@keyframes u75-fall { 0% { transform:translate(0,0) } 20% { transform:translate(0,-8px) } 100% { transform:translate(var(--dx),var(--dy)) rotate(140deg); opacity:0 } }
@keyframes u75-bank { 0% { transform:translate(0,0) } 100% { transform:translate(var(--dx),var(--dy)) scale(.5) } }
@keyframes u75-catch { 0% { transform:translateY(0) } 33% { transform:translateY(-29px) } 100% { transform:translateY(104px); opacity:0 } }
@media(prefers-reduced-motion:reduce) {
  .playfield .u75-stage * { animation:none!important; transition:none!important }
  .playfield .u75-trace,.playfield .u75-catch { display:none }
}
`
