export const styles = `<style>
.playfield .mtq {
  --bg:#26172f; --main:#ffcd71; --hot:#f27991; --alt:#70d1cc; --ink:#fff3d9;
  position:absolute; inset:0; width:800px; height:560px; overflow:hidden; color:var(--ink);
  background:var(--bg); font:18px/1.35 system-ui,'Microsoft YaHei',sans-serif;
  user-select:none; isolation:isolate; text-align:left;
}
.playfield .mtq svg{display:block; pointer-events:none}
.playfield .mtq-back,.playfield .mtq-header,.playfield .mtq-sign,.playfield .mtq-column,
.playfield .mtq-card,.playfield .mtq-cue,.playfield .mtq-point{position:absolute}
.playfield .mtq-header{left:78px; right:20px; height:62px; display:flex; align-items:center; font-weight:700; white-space:nowrap; text-shadow:0 2px #321229}
.playfield .mtq-act{width:106px; color:var(--main); font-size:20px}
.playfield .mtq-scene{font:bold 23px/1.2 'STKaiti','KaiTi','Microsoft YaHei',serif}
.playfield .mtq-previous{position:absolute; left:246px; width:128px; text-align:center; color:var(--main); font-size:19px}
.playfield .mtq-previous b{font-size:25px; color:var(--alt)}
.playfield .mtq-score{margin-left:auto; display:flex; align-items:center; gap:10px; color:var(--ink); font-size:20px}
.playfield .mtq-score strong{font:900 30px/1.2 system-ui; color:var(--main); font-variant-numeric:tabular-nums}
.playfield .mtq-score span{font-size:18px; color:#ffc6a1}
.playfield .mtq-score em{font:700 17px/1.4 system-ui,'Microsoft YaHei',sans-serif; border:1px solid #ffbf774f; border-radius:18px; padding:2px 11px; color:#ffdc9b; background:#310f29b0}
.playfield .mtq-score em.mtq-won{color:var(--alt); border-color:#70d1ccaa}
.playfield .mtq-sign{width:164px; height:91px; top:62px; transform-origin:50% 0; filter:drop-shadow(0 4px 3px #2b0e27aa)}
.playfield .mtq-goal{position:absolute; left:13.5px; top:15px; transform:rotate(-5deg)}
.playfield .mtq-sign>svg{position:absolute; inset:0}
.playfield .mtq-sign strong{position:absolute; left:72px; width:74px; top:17px; font-size:22px; text-align:center; letter-spacing:2px}
.playfield .mtq-stars{position:absolute; top:47px; left:72px; width:74px; font-size:16px; display:flex; justify-content:center; align-items:center; color:#ffe0a8; font-weight:600}
.playfield .mtq-stars svg:first-child{margin-left:2px}
.playfield .mtq-match strong{color:#b6ffde}
.playfield .mtq .mtq-column{width:210px; height:228px; top:149px; display:block; border-radius:55px 55px 22px 22px; color:var(--ink)}
.playfield .mtq-puppet{position:absolute; top:0; left:35px; width:140px; height:183px; display:block; filter:drop-shadow(0 4px 2px #220e28a3); transform-origin:50% 98%}
.playfield .mtq-doll{position:absolute; left:0; top:83px}
.playfield .mtq-head{position:absolute; left:4px; top:0; transform-origin:50% 86%; animation:mtq-tilt 4s ease-in-out var(--lag) infinite; filter:drop-shadow(0 3px 0 #4e18285c)}
.playfield .mtq-caption{position:absolute; top:184px; left:48px; width:114px; height:36px; font-weight:700; font-size:21px; text-align:center; line-height:32px; letter-spacing:3px; border-radius:7px 16px; box-shadow:0 3px #30162d; background:linear-gradient(#662940,#43203a); border:2px solid #d69960}
.playfield .mtq-caption::before,.playfield .mtq-caption::after{content:''; display:block; position:absolute; width:6px; height:6px; top:13px; left:10px; background:#ffcf82; transform:rotate(45deg)}
.playfield .mtq-caption::after{left:auto; right:10px}
.playfield .mtq-preview{position:absolute; top:181px; left:20px; width:170px; height:46px; background:#211429; border:2px solid var(--alt); border-radius:25px; display:flex; align-items:center; justify-content:center; gap:9px; box-shadow:0 2px 5px #240d22; animation:mtq-pop .24s ease-out}
.playfield .mtq-preview span{width:40px; height:40px; border-radius:100%; background:#80566b}
.playfield .mtq-preview .mtq-hit{background:#9bffe5; box-shadow:0 0 6px #94efde}
.playfield .mtq button.mtq-column::before{content:''; position:absolute; inset:5px 19px 26px; border-radius:50%; background:radial-gradient(ellipse,#ffeca89c,transparent 73%)}
.playfield .mtq button .mtq-puppet{filter:drop-shadow(0 0 3px #ffde86) drop-shadow(0 4px 3px #351932)}
.playfield .mtq .mtq-card{top:403px; width:170px; height:139px; background:radial-gradient(ellipse at 40% 32%,#fff8d9 10%,#ffd68b 73%,#bb6446); border:3px solid #fff0ac; border-radius:25px 12px 17px 13px; color:#422036; display:block; box-shadow:0 4px #a3503c,0 7px 5px #1c0a21, inset 0 0 0 2px #a8563b; transform:rotate(var(--angle)); transition:transform .15s}
.playfield .mtq-card::before{content:''; position:absolute; inset:5px; border:1.5px dashed #af5d48; border-radius:18px 7px 11px 8px}
.playfield .mtq-art{position:absolute; left:7px; top:0; transform:rotate(-6deg); filter:drop-shadow(1px 3px 0 #74224450)}
.playfield .mtq-name{position:absolute; top:12px; right:22px; font:900 27px/1.2 'STKaiti','KaiTi','Microsoft YaHei',serif; writing-mode:vertical-rl; letter-spacing:4px; border-block:1px solid #b55f42; padding:2px 3px 0}
.playfield .mtq-band{position:absolute; bottom:5px; left:5px; right:5px; height:36px; display:flex; align-items:center; justify-content:center; gap:6px; font-size:19px; font-weight:700; color:#fff2c8; background:#531f38; border-radius:5px 5px 10px 7px}
.playfield .mtq .mtq-picked{border-color:#affeec; box-shadow:0 0 0 2px #48cbb8,0 0 16px #7cfff5aa, inset 0 0 0 2px #6a4635; transform:translateY(-5px)}
.playfield .mtq-picked .mtq-band{background:#124a48; color:#ceffe9}
.playfield .mtq .mtq-dim{filter:brightness(.61) saturate(.75); transform:scale(.94) rotate(var(--angle))}
.playfield .mtq-cue{left:402px; top:404px; width:363px; height:138px; text-align:center; white-space:nowrap; color:var(--ink)}
.playfield .mtq-task{font-size:18px; color:#ffdcab}
.playfield .mtq-instruction{display:flex; align-items:center; justify-content:center; gap:12px; height:57px; font-weight:750; font-size:23px; letter-spacing:1px}
.playfield .mtq-instruction b{font-size:18px; line-height:30px; border-radius:4px; color:#37182b; background:var(--main); padding:0 8px; transform:rotate(-2deg)}
.playfield .mtq-instruction b.mtq-last{background:var(--alt)}
.playfield .mtq-effect{font-weight:600; font-size:19px; line-height:26px; color:var(--main)}
.playfield .mtq-note{margin-top:4px; font-size:17px; line-height:24px; color:#ffd4bd}
.playfield .mtq-note strong{color:var(--alt)}
.playfield .mtq-point{pointer-events:none; top:67px; right:-13px; filter:drop-shadow(0 2px 2px #4a1d2aab); animation:mtq-point 1s ease-in-out infinite; z-index:2}
.playfield .mtq-column .mtq-point{top:77px; right:4px}
.playfield .mtq-arrive .mtq-puppet{animation:mtq-move .47s cubic-bezier(.19,.69,.24,1) both}
.playfield .mtq-open .mtq-sign{animation:mtq-descend .43s ease-out both}
.playfield .mtq-open .mtq-previous{animation:mtq-pop .32s ease-out}
.playfield .mtq button:focus-visible{outline:3px solid #affff0; outline-offset:3px}
.playfield .mtq button:active{transform:scale(.97)}
@media (hover:hover){
  .playfield .mtq button.mtq-card:hover{transform:translateY(-6px) rotate(0); box-shadow:0 4px #b86e38,0 0 18px #ffbc6385,inset 0 0 0 2px #b24931}
  .playfield .mtq button.mtq-column:hover .mtq-puppet{transform:translateY(-4px) scale(1.04)}
  .playfield .mtq button.mtq-column:hover .mtq-preview{border-color:#fff3b2; box-shadow:0 0 12px #ffcd71}
}
@keyframes mtq-tilt{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg) translateY(-2px)}}
@keyframes mtq-point{0%,100%{transform:translate(2px,4px) rotate(-26deg)}50%{transform:translate(-5px,-4px) rotate(-31deg)}}
@keyframes mtq-pop{0%{transform:scale(.82)}78%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes mtq-move{0%{transform:translateX(var(--from)) rotate(-6deg)}50%{transform:translate(calc(var(--from) * .48),var(--jump)) rotate(8deg)}90%{transform:translateY(3px)}100%{transform:none}}
@keyframes mtq-descend{0%{transform:translateY(-46px) rotate(-5deg); opacity:.1}65%{transform:translateY(4px) rotate(2deg)}100%{transform:none}}
@media(prefers-reduced-motion:reduce){.playfield .mtq *{animation:none!important; transition:none!important}}
</style>`
