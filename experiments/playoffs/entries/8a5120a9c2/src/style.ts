export const style = `
.playfield .dp-shop {
  position:absolute;inset:0;overflow:hidden;width:800px;height:560px;isolation:isolate;
  background:var(--bg);color:var(--ink);user-select:none;line-height:1.15;font-weight:700;
  font-family:system-ui,"Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;
}
.playfield .dp-shop svg {display:block;pointer-events:none}
.playfield .dp-room {position:absolute;inset:0}
.playfield .dp-meter,.playfield .dp-tip,.playfield .dp-plaque,.playfield .dp-load,.playfield .dp-note {
  position:absolute;display:flex;align-items:center;justify-content:center;white-space:nowrap;
  text-shadow:0 2px 1px #471e1b;pointer-events:none;
}
.playfield .dp-meter {top:6px;height:45px;font-size:18px;gap:4px}
.playfield .dp-meter b {font-size:26px;color:#ffda85;line-height:1}
.playfield .dp-meter span {font-size:16px}
.playfield .dp-fuel {left:9px;width:130px;gap:2px}
.playfield .dp-logs {width:37px;height:33px}
.playfield .dp-served {left:148px;width:169px}
.playfield .dp-served b {margin-left:4px}
.playfield .dp-score {left:326px;width:127px}
.playfield .dp-star {width:22px;height:22px;flex:none}
.playfield .dp-score .dp-star {width:26px;height:26px}
.playfield .dp-goal {left:468px;width:324px;gap:10px;text-shadow:0 2px #213832}
.playfield .dp-goal strong {color:#ffe18c;font-size:20px}
.playfield .dp-goal span {padding-left:10px;border-left:1px solid #a1b296}
.playfield .dp-tip {left:0;top:55px;height:35px;width:455px;font-size:20px;color:#ffe698;gap:15px}
.playfield .dp-tip span {font-size:17px;color:var(--ink);border-left:2px solid #d57549;padding-left:14px}
.playfield .dp-plaque {font-size:18px;top:510px;height:28px;width:104px;letter-spacing:2px;color:#ffdfa4}
.playfield .dp-shop .dp-seat {
  position:absolute;width:104px;height:136px;border:0;background:none;overflow:visible;
  line-height:1;display:block;transition:transform .16s ease;touch-action:manipulation;
}
.playfield .dp-shop button.dp-seat {height:166px;cursor:pointer;border-radius:12px;z-index:2}
.playfield .dp-seat .dp-person {position:absolute;left:2px;top:31px;width:100px;height:105px;filter:drop-shadow(0 3px 1px #3c151a59)}
.playfield .dp-order {
  position:absolute;top:0;left:3px;width:98px;height:39px;display:flex;align-items:center;justify-content:center;
  color:#4f2924;border:2px solid #562a22;border-radius:6px 9px 6px 8px;
  background:linear-gradient(170deg,#fff4d4,#ffe3a6);box-shadow:inset 0 0 0 2px #ffefc2,0 3px 0 #4c251c85;
  font-size:16px;font-weight:800;white-space:nowrap;
}
.playfield .dp-order strong {font-size:26px;font-weight:900;margin-right:1px}
.playfield .dp-order span {margin:3px 3px 0 0;padding-right:4px;border-right:1px solid #c58858}
.playfield .dp-order b {font-size:21px;color:var(--sauce);font-weight:900}
.playfield .dp-order .dp-spice {width:25px;height:27px;flex:none}
.playfield .dp-ready .dp-order {background:linear-gradient(#fff4a6,#ffca56);box-shadow:0 0 0 2px #ffd366,0 4px 0 #6f3523}
.playfield .dp-ready:before {
  content:"";position:absolute;inset:0 1px 31px;border:2px solid #ffd970;border-radius:10px 10px 24px 24px;
  background:linear-gradient(110deg,#ffc95424,#ffcf4538);box-shadow:inset 0 0 14px #ffce4c80,0 0 9px #ffcd4780;
}
.playfield .dp-ready:after {
  content:"";position:absolute;top:102px;left:6px;width:12px;height:18px;background:#fff5ac;
  clip-path:polygon(50% 0,63% 38%,100% 50%,63% 58%,50% 100%,36% 58%,0 50%,36% 40%);
}
.playfield .dp-dim {filter:grayscale(1);opacity:.69}
.playfield .dp-dim .dp-order {background:#e1d6c6}
.playfield .dp-back .dp-person {transform:scale(.94);transform-origin:bottom}
.playfield .dp-advance {animation:dp-advance .29s ease-out}
.playfield .dp-ready:hover {transform:translateY(-4px)}
.playfield .dp-ready:hover:before {background:#ffca3e55;box-shadow:inset 0 0 12px #fff89b,0 0 12px #ffe98e}
.playfield .dp-shop button:focus-visible {outline:3px solid #fffbd5;outline-offset:2px}
.playfield .dp-shop button:enabled:active {transform:translateY(2px)}
.playfield .dp-pointer {position:absolute;z-index:4;right:-6px;top:85px;width:46px;height:52px;filter:drop-shadow(0 3px 2px #35182499);animation:dp-nudge 1.15s ease-in-out 5}
.playfield .dp-awards {position:absolute;left:501px;top:62px;width:261px;height:34px;display:flex;align-items:center;justify-content:center;gap:3px}
.playfield .dp-awards>div {
  display:flex;align-items:center;justify-content:center;white-space:nowrap;flex:none;
  border:2px solid #482023;border-radius:7px;background:#572c27;color:#ffe4ab;
  height:34px;padding:0 5px;font-size:16px;box-shadow:0 2px #35191e,inset 0 0 0 1px #ae693f;
}
.playfield .dp-awards>div.dp-on {color:#44241d;background:#ffe28b;box-shadow:0 2px #35191e,0 0 10px #ffc955}
.playfield .dp-awards .dp-star {width:20px;height:20px}
.playfield .dp-pot {position:absolute;width:334px;height:218px;left:465px;top:97px;overflow:visible}
.playfield .dp-load {left:570px;top:101px;height:32px;width:124px;border-radius:20px;border:2px solid #d39a56;background:#412128;font-size:17px;gap:5px;box-shadow:0 2px 2px #39212088}
.playfield .dp-load b {font-size:24px;color:#ffda75}
.playfield .dp-load.dp-golden {background:#9c3920;border-color:#ffdc64}
.playfield .dp-note {left:465px;top:309px;width:335px;height:38px;gap:5px;font-size:18px;background:#572926;border-block:2px solid #b97145;box-shadow:0 2px 2px #49232777}
.playfield .dp-note span {display:flex;align-items:center;gap:1px;padding-left:9px;margin-left:5px;color:#ffda7c;border-left:1px solid #b36a49}
.playfield .dp-counter {position:absolute;left:467px;top:346px;width:330px;height:109px;display:flex;pointer-events:none}
.playfield .dp-client {position:relative;width:110px}
.playfield .dp-place {position:absolute;inset:0}
.playfield .dp-place .dp-person {width:74px;height:78px;position:absolute;top:0;left:14px;animation:dp-arrive .28s ease-out}
.playfield .dp-bowl {position:absolute;bottom:0;left:6px;width:98px;height:60px;overflow:visible}
.playfield .dp-place .dp-spice {position:absolute;bottom:12px;right:11px;width:30px;height:30px}
.playfield .dp-serving {position:absolute;top:74px;left:17px;min-width:53px;height:22px;line-height:22px;border-radius:7px;background:#fff3cb;text-align:center;font-size:16px;font-weight:900}
.playfield .dp-leaving {animation:dp-leave 1.35s ease-in forwards}
.playfield .dp-match .dp-dish {filter:drop-shadow(0 0 4px #ffff89);animation:dp-shine .55s ease-out 4 alternate}
.playfield .dp-match .dp-place:after {content:"";position:absolute;right:5px;bottom:30px;width:16px;height:21px;background:#fff7a6;clip-path:polygon(50% 0,65% 37%,100% 50%,65% 62%,50% 100%,35% 62%,0 50%,35% 37%);animation:dp-shine .45s ease-out 4 alternate}
.playfield .dp-controls {display:flex;position:absolute;top:470px;left:474px;gap:10px}
.playfield .dp-controls button {
  position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  line-height:1.13;white-space:nowrap;height:73px;cursor:pointer;touch-action:manipulation;
  border:2px solid #381e22;border-radius:13px;transition:transform .15s,filter .15s;
  box-shadow:0 5px 0 #381b1d,inset 0 0 0 2px #ffe0a789,inset 0 -4px #50212238;
}
.playfield .dp-controls .dp-reset {width:145px;background:linear-gradient(#b5e0ad,var(--alt));color:#233f37}
.playfield .dp-controls .dp-cook {width:161px;background:linear-gradient(#ff9360,var(--hot) 45%,#e95738);color:#48211e}
.playfield .dp-controls strong {font-size:26px;font-weight:900;letter-spacing:1px}
.playfield .dp-controls span {font-size:21px;letter-spacing:0}
.playfield .dp-controls small {font-size:16px;font-weight:700}
.playfield .dp-controls button:disabled {cursor:default;background:#654439;color:#e5c9ac;box-shadow:0 4px #301619,inset 0 0 0 2px #ae7354}
.playfield .dp-controls button:enabled:hover {filter:brightness(1.09);transform:translateY(-2px)}
.playfield .dp-cook .dp-pointer {right:0;top:16px;width:39px;height:44px}
.playfield .dp-fire {transform-origin:167px 212px;animation:dp-flicker .55s ease-in-out 6 alternate}
.playfield .dp-steam {opacity:.57;animation:dp-waft 2.1s ease-in-out 3}
.playfield .dp-full {filter:drop-shadow(0 0 6px #ffbc3c);animation:dp-shine .72s ease-in-out 4 alternate}
.playfield .dp-drop {animation:dp-drop .45s cubic-bezier(.3,.05,.52,.97) both}
.playfield .dp-splash {animation:dp-splash .43s ease-out both}
.playfield .dp-boil .dp-steam {animation:dp-puff 1.18s ease-out forwards}
@keyframes dp-advance {from {transform:translateY(-45px);opacity:.6}}
@keyframes dp-nudge {50% {transform:translate(-5px,-7px) rotate(-9deg)}}
@keyframes dp-arrive {from {opacity:0;transform:translateX(-12px)}}
@keyframes dp-leave {0%,55% {transform:translateY(0);opacity:1}100% {transform:translateY(-28px);opacity:0}}
@keyframes dp-flicker {to {transform:scaleY(.79)}}
@keyframes dp-waft {0%,100% {opacity:.32;transform:translateY(1px)}50% {opacity:.83;transform:translateY(-5px)}}
@keyframes dp-puff {0% {opacity:.35;transform:translateY(11px)}25% {opacity:.9}100% {opacity:0;transform:translateY(-39px)}}
@keyframes dp-shine {to {filter:drop-shadow(0 0 8px #ffe747) brightness(1.35)}}
@keyframes dp-drop {0% {transform:translateY(-78px) rotate(20deg);opacity:0}28% {opacity:1}61% {transform:translateY(6px) scale(1.08,.8)}82% {transform:translateY(-4px)}100% {transform:none}}
@keyframes dp-splash {0% {opacity:0}24% {opacity:1}100% {opacity:0;transform:translateY(-17px)}}
@media (prefers-reduced-motion:reduce) {
  .playfield .dp-shop *,.playfield .dp-shop *:after {animation:none!important;transition:none!important}
  .playfield .dp-shop .dp-leaving,.playfield .dp-shop .dp-splash {display:none}
}
`
