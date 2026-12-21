import { cream, gold, ink, lava, leaf } from './art';
import { directions, slope } from './core/game';

export const style = `<style>
.drake{position:relative;width:800px;height:560px;overflow:hidden;background:${ink};color:${cream};font:800 18px/1.1 'Microsoft YaHei',sans-serif;user-select:none;--bg:${cream};--ink:${ink};--main:${leaf};--alt:${gold};--hot:${lava}}
.drake svg{display:block;pointer-events:none;stroke-linejoin:round;stroke-linecap:round;text-anchor:middle;font-weight:800}
.drake button{position:absolute;top:481px;width:168px;height:68px;padding:0;border:0;box-shadow:none;background:transparent;color:${cream};cursor:pointer;font:inherit;touch-action:manipulation;border-radius:20px}
.drake button:active{transform:translateY(3px)}.drake button:focus-visible{outline:3px solid ${cream}}
.drake .press{display:none}.drake .shadow{opacity:.28}.drake .ray{opacity:.56;stroke-dasharray:6 7}
.drake .head{transform-origin:0 -20px;transition:transform 80ms}.drake .breath{transform-origin:0 0;animation:dr-breathe 2s ease-in-out infinite}
${directions.map(d => {
  const held = `.drake:has(button[data-play="${d}"]:active)`;
  return `${held} .press.${d}{display:inline}${held} .ray.${d}{stroke-dasharray:none;stroke:${lava};opacity:1;stroke-width:5}${held} .prey.${d}{filter:drop-shadow(2px 0 ${gold}) drop-shadow(-2px 0 ${gold}) drop-shadow(0 2px ${gold}) drop-shadow(0 -2px ${gold})}${held} .shadow:not(.${d}){opacity:1}${held} .shadow.${d}{opacity:0}${held} .head{transform:translateX(${slope[d]*4}px) rotate(${slope[d]*19}deg) scale(1.14,1.06)}`;
}).join('')}
.drake.fired .fresh{animation:dr-appear .5s both}.drake.fired button{animation:dr-light .5s both}
.drake.fired .fall{animation:dr-fall .18s .32s ease-in both}.drake.fired .recoil{animation:dr-slip .14s .18s ease-out both}
.drake .flame{animation:dr-burst .26s both;stroke-dasharray:1;stroke-dashoffset:1}
.drake .flee{animation:dr-flee .24s var(--delay) ease-out both}.drake .plume{animation:dr-scatter .3s var(--delay) ease-out both}
.drake .saved{animation:dr-wiggle .42s var(--delay) both}.drake .rest{animation:dr-rest .25s .35s both}
.drake .taken{animation:dr-taken .5s both}@keyframes dr-taken{0%,84%{opacity:1}100%{opacity:0}}
.drake .warning{animation:dr-warn .85s ease-in-out infinite alternate}.drake .tap{animation:dr-tap .19s both}
@keyframes dr-breathe{50%{transform:scale(1.02,.96)}}
@keyframes dr-appear{0%,84%{opacity:0}100%{opacity:1}}
@keyframes dr-light{0%,94%{opacity:.45}100%{opacity:1}}
@keyframes dr-fall{from{transform:translateY(-42px)}to{transform:translateY(0)}}
@keyframes dr-slip{from{transform:translateX(var(--dx))}75%{transform:translateX(var(--bounce))}to{transform:none}}
@keyframes dr-burst{0%{stroke-dashoffset:1;opacity:1}69%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
@keyframes dr-flee{0%{opacity:1}100%{transform:translate(var(--jump),-62px) rotate(110deg) scale(.55);opacity:0}}
@keyframes dr-scatter{0%{opacity:0;transform:scale(.1)}18%{opacity:1}100%{transform:translate(var(--x),var(--y)) rotate(160deg) scale(.55);opacity:0}}
@keyframes dr-wiggle{30%{transform:rotate(-12deg)}65%{transform:rotate(10deg)}}
@keyframes dr-rest{to{transform:scale(1.12,.69)}}
@keyframes dr-warn{to{transform:translateY(3px)}}
@keyframes dr-tap{40%{transform:translateX(var(--turn)) scale(1.08,.93)}}
</style>`;
