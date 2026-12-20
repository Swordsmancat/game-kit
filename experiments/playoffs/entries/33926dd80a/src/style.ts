export const styles = `<style>
.playfield .dp {
  position:absolute; inset:0; width:800px; height:560px; overflow:hidden; color:var(--ink);
  font-weight:700; line-height:1.25; isolation:isolate; font-variant-numeric:tabular-nums; user-select:none;
}
.playfield .dp svg { display:block; pointer-events:none }
.playfield .dp .dpTop { position:absolute; inset:0 0 auto; height:49px; display:flex; align-items:center;
  justify-content:space-around; white-space:nowrap; text-shadow:0 2px #481e27; font-size:20px; }
.playfield .dp .dpTop span { display:flex; align-items:center; gap:6px }
.playfield .dp .dpTop b { font-size:28px; font-weight:900; color:#ffdf8d; line-height:1; }
.playfield .dp .dpTop small { font-size:16px; margin-left:5px; color:#ffe3af }
.playfield .dp .dpTop i { height:23px; width:4px; background:#e89e5b; border-radius:100% }
.playfield .dp .dpTop .dpShort { color:#fff2ab; text-decoration:underline #ff8d64 3px; text-underline-offset:4px }
.playfield .dp .dpSeat { position:absolute; top:0; width:210px; height:246px; }
.playfield .dp .dpCustomer { position:absolute; top:61px; left:5px; width:200px; height:150px; }
.playfield .dp .dpHead { animation:dpBreathe 3.9s ease-in-out infinite; }
.playfield .dp .dpEyes { animation:dpBlink 4s infinite; }
.playfield .dp .dpGone { opacity:.45; filter:saturate(.5); transform:translateY(7px) }
.playfield .dp .dpTicket { position:absolute; top:142px; left:3px; width:204px; height:100px; }
.playfield .dp .dpTicket svg { position:absolute; inset:0; width:204px; height:100px; }
.playfield .dp .dpLabel { position:absolute; top:54px; left:10px; right:10px; height:38px; display:flex; align-items:center;
  justify-content:center; gap:7px; white-space:nowrap; color:#49252a; font-size:21px; font-weight:850; }
.playfield .dp .dpLabel b { font-size:23px; color:#9c3624 }
.playfield .dp .dpLabel em { color:#fff5cf; background:#ac3629; padding:4px 7px; border-radius:5px 8px 4px 7px;
  font-weight:800; font-size:18px; font-style:normal; transform:rotate(-3deg); }
.playfield .dp .dpWaiting { color:#f6e4b3; font-size:20px; text-shadow:0 2px #41202a; }
.playfield .dp .dpReady { color:#ffed92; font-size:21px; text-shadow:0 2px #773324; }
.playfield .dp .dpHot { color:#ffd9ae }
.playfield .dp .dpAct { transition:transform .12s, filter .12s; cursor:pointer; outline-offset:2px; border-radius:20px; touch-action:manipulation; }
.playfield .dp .dpAct:hover { filter:brightness(1.08); transform:translateY(-3px) }
.playfield .dp .dpAct:focus-visible { outline:4px solid #fff6b8; }
.playfield .dp .dpAct:active { transform:translateY(3px) scale(.98); filter:brightness(.94) }
.playfield .dp .dpPot { position:absolute; inset:0; pointer-events:none; overflow:visible }
.playfield .dp .dpSteam { animation:dpSteam 2.8s linear infinite; opacity:.5 }
.playfield .dp .dpBubble { animation:dpBubbles 2.1s ease-in-out infinite; }
.playfield .dp .dpFloat { animation:dpBob 2.2s ease-in-out infinite; }
.playfield .dp .dpDrop { animation:dpDrop .4s cubic-bezier(.24,.67,.28,1) backwards; }
.playfield .dp .dpPop { animation:dpPop .5s ease-out backwards; }
.playfield .dp .dpGlint { animation:dpTwinkle 1.8s ease-in-out infinite; }
.playfield .dp .dpArrow { animation:dpArrow 2.3s ease-in-out infinite; }
.playfield .dp .dpDelivery { animation:dpDeliver .63s ease-in-out both; opacity:0; }
.playfield .dp .dpBurst { animation:dpBurst .55s ease-out both; opacity:0; }
.playfield .dp .dpReport { position:absolute; top:401px; width:100%; text-align:center; font-size:22px; line-height:40px; font-weight:800;
  color:#fff2cd; text-shadow:0 2px 2px #211b25; animation:dpSay .24s ease-out; }
.playfield .dp .dpReport.dpGreat { color:#ffe381; }
.playfield .dp .dpReport.dpLoss { color:#ffab85; }
.playfield .dp .dpBottom { position:absolute; left:0; bottom:0; height:104px; width:100%; display:flex; align-items:center; justify-content:space-between;
  padding:1px 16px 6px; background:#37202aeb; border-top:4px solid #a96043; box-shadow:inset 0 3px #512f2e; }
.playfield .dp .dpTool { width:205px; height:77px; display:flex; gap:6px; align-items:center; justify-content:center; border-radius:19px 14px 19px 15px;
  color:#55242b; border:3px solid #311923; background:var(--main); box-shadow:inset 0 4px #ffe59b, inset 0 -6px #d38446,0 4px #180f18;
  font-size:23px; font-weight:900; text-align:center; padding-bottom:3px; white-space:nowrap; }
.playfield .dp .dpTool small { display:block; font-size:16px; font-weight:750; margin-top:3px; }
.playfield .dp .dpTool.dpScoop { background:var(--alt); color:#193f37; box-shadow:inset 0 4px #d6f4b1, inset 0 -6px #559778,0 4px #180f18; }
.playfield .dp .dpTool.dpScoop.dpAct { outline:3px solid #ffe29a; outline-offset:1px; }
.playfield .dp .dpTool.dpDanger { background:var(--hot); box-shadow:inset 0 4px #ffa773,inset 0 -6px #bc493b,0 4px #180f18; color:#3a1e25; }
.playfield .dp .dpTool.dpIdle { background:#6c4c43; color:#dec9ac; box-shadow:inset 0 3px #8e6953,inset 0 -6px #4d3334; }
.playfield .dp .dpTool.dpIdle svg { opacity:.6; filter:grayscale(.6); }
.playfield .dp .dpRules { font-size:18px; text-align:center; line-height:1.45; }
.playfield .dp .dpRules b { font-size:20px; color:var(--main); }
.playfield .dp .dpRules strong { color:#ffa180; font-size:19px; }
@keyframes dpBlink { 0%,88%,94%,100% { transform:scaleY(1) } 91% { transform:scaleY(.1) } }
@keyframes dpBreathe { 0%,100% { transform:translateY(0) } 50% { transform:translateY(2px) } }
@keyframes dpSteam { 0% { transform:translateY(11px); opacity:0 } 45% { opacity:.62 } 100% { transform:translate(5px,-18px); opacity:0 } }
@keyframes dpBubbles { 0%,100% { transform:scale(.55); opacity:.18 } 65% { transform:scale(1.05); opacity:.84 } }
@keyframes dpBob { 0%,100% { transform:translateY(0) rotate(-1deg) } 50% { transform:translateY(-3px) rotate(1deg) } }
@keyframes dpDrop { 0% { transform:translateY(-118px) scale(.72); opacity:.1 } 74% { transform:translateY(6px); opacity:1 } 100% { transform:translateY(0) } }
@keyframes dpPop { 0% { transform:translateY(14px) scale(.8) } 60% { transform:translateY(-6px) scale(1.07) } 100% { transform:translateY(0) } }
@keyframes dpTwinkle { 0%,100% { opacity:.45 } 50% { opacity:1 } }
@keyframes dpArrow { 0%,100% { transform:translateY(-3px); opacity:.6 } 50% { transform:translateY(4px); opacity:1 } }
@keyframes dpDeliver { 0% { transform:translateY(0) scale(.92); opacity:1 } 78% { transform:translateY(-125px) scale(.85); opacity:1 } 100% { transform:translateY(-142px) scale(.67); opacity:0 } }
@keyframes dpBurst { 0% { transform:scale(.7); opacity:1 } 100% { transform:scale(1.45); opacity:0 } }
@keyframes dpSay { from { transform:translateY(4px); opacity:.45 } to { transform:none; opacity:1 } }
@media (prefers-reduced-motion:reduce) { .playfield .dp * { animation:none !important; transition:none !important } }
</style>`
