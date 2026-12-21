export const style = `<style>
.px94,.px94 *{box-sizing:border-box}
.px94{position:relative;width:800px;height:560px;overflow:hidden;color:#fff8de;background:#222044;font:600 17px/1.3 system-ui,"Microsoft YaHei",sans-serif;isolation:isolate}
.px94 svg{display:block;overflow:visible}
.px94 .px94-scene{position:absolute;inset:0;pointer-events:none}
.px94 .px94-bee{appearance:none;position:absolute;width:44px;height:44px;margin:0;padding:0;overflow:visible;background:#2c245bdb;border:0;border-radius:50%;box-shadow:0 3px 5px #140f38b0,0 0 0 2px #3627548c;cursor:pointer;outline:0;touch-action:manipulation;transition:background .14s,transform .14s}
.px94 .px94-bee::before{content:"";position:absolute;inset:0;border:2px dashed #fff7c4;border-radius:50%;pointer-events:none}
.px94 .px94-bee svg{pointer-events:none}
.px94 .px94-bee:is(:hover,:focus-visible,:active){background:#275b59;box-shadow:0 0 0 3px #94e3ae,0 0 15px #94e3ae91;transform:scale(1.08)}
.px94 .px94-bee:focus-visible{outline:3px solid #fff8de;outline-offset:4px}
.px94 .px94-bee:active{transform:translate(var(--press-x),var(--press-y)) scale(.93)}
.px94 .px94-bee.px94-lead::before{border-color:#ffdf68;animation:px94-spin 12s linear infinite}
.px94 .px94-bee.px94-lead{background:#82485c;box-shadow:0 0 0 2px #ffa65088,0 0 17px #ffdf68aa}
.px94 .px94-pollen{animation:px94-pulse 1.1s ease-in-out infinite alternate}
.px94 .px94-preview{opacity:0;transition:opacity .1s}
.px94 .px94-preview path:last-of-type{animation:px94-flow .7s linear infinite}
.px94:not(:has(.px94-bee:is(:hover,:active,:focus-visible))) .px94-tip{animation:px94-tip 2.4s var(--total) ease-out both}
.px94:has(.px94-bee:active) .px94-press{transform:scale(.83)}
.px94 .px94-press{transition:transform .12s}
.px94 .px94-wait{animation:px94-wait var(--total) step-end both}
.px94 .px94-lift{animation:px94-lift .19s var(--total) ease-out backwards}
.px94 .px94-travel{animation:px94-travel var(--duration) var(--launch) linear both}
.px94 .px94-line{stroke-dasharray:1;animation:px94-line var(--duration) var(--launch) linear both,px94-fade .25s var(--arrival) ease-out forwards}
.px94 .px94-pop{animation:px94-pop .29s var(--arrival) cubic-bezier(.22,.78,.35,1) both}
.px94 .px94-close{animation:px94-close 70ms var(--arrival) ease-in both}
.px94 .px94-splash{animation:px94-splash .46s var(--arrival) ease-out both}
.px94 .px94-press,.px94 .px94-pop,.px94 .px94-close,.px94 .px94-splash,.px94 .px94-lift{transform-origin:0 0}
@keyframes px94-wait{from{visibility:hidden}to{visibility:visible}}
@keyframes px94-tip{0%,30%,65%,100%{opacity:0}13%,48%{opacity:1}}
@keyframes px94-flow{to{stroke-dashoffset:-18}}
@keyframes px94-spin{to{transform:rotate(360deg)}}
@keyframes px94-pulse{to{transform:scale(1.25);filter:brightness(1.35)}}
@keyframes px94-lift{from{opacity:0;transform:scale(.75)}to{opacity:1;transform:scale(1)}}
@keyframes px94-travel{0%{opacity:0;transform:translate(0,0)}1%,99%{opacity:1}100%{opacity:0;transform:translate(var(--tx),var(--ty))}}
@keyframes px94-line{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes px94-fade{to{opacity:0}}
@keyframes px94-pop{0%,22%{opacity:0;transform:scale(.32,.17)}55%{opacity:1;transform:scale(1.13,1.18)}78%{transform:scale(.94,.9)}100%{opacity:1;transform:scale(1)}}
@keyframes px94-close{0%{opacity:1;transform:scale(1)}80%{opacity:1;transform:scale(1.18,.44)}100%{opacity:0;transform:scale(.9,.24)}}
@keyframes px94-splash{0%,12%{opacity:0;transform:scale(.25)}32%{opacity:1}100%{opacity:0;transform:scale(1.47)}}
</style>`;
