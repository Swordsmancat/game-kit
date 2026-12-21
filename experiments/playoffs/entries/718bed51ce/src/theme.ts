export const theme = `<style>
.polar-night{position:relative;display:block;isolation:isolate;width:800px;height:560px;overflow:hidden;background:#102240;color:#f1fcff;font-family:'Microsoft YaHei',system-ui,sans-serif;user-select:none;touch-action:none}
.polar-night svg{display:block;pointer-events:none}
.polar-night text{font-family:inherit;font-weight:700;fill:#f1fcff;text-anchor:middle}
.polar-night .pn-bold{font-weight:900;paint-order:stroke;stroke:#102240;stroke-width:5px;stroke-linejoin:round}
.polar-night .pn-gold{fill:#ffe081}.polar-night .pn-mint{fill:#87ffde}.polar-night .pn-warn{fill:#ff9168}
.polar-night .pn-button{position:absolute;display:grid;place-items:center;padding:0;width:64px;height:48px;box-sizing:border-box;background:linear-gradient(#ebfffa,#a8f5e4);border:2px solid #56cecb;border-top-color:white;border-radius:17px;box-shadow:0 4px 0 #288a9a,0 6px 0 #0a2747,0 8px 10px #071c3570;color:#153e5b;cursor:pointer;transition:transform .1s;touch-action:manipulation}
.polar-night .pn-button:disabled{background:#194363;border-color:#326384;color:#618da8;box-shadow:0 4px #112b47;cursor:default}
.polar-night .pn-button:focus-visible{outline:3px solid #ffe081;outline-offset:5px}
.polar-night .pn-button:enabled:active{transform:translateY(4px);box-shadow:0 2px #0a2747}
.polar-night .pn-aim{display:none}
${['up','down','left','right'].map(d => `
.playfield[data-aim="${d}"] .polar-night .pn-aim-${d},.polar-night:has([data-swipe="${d}"]:focus-visible) .pn-aim-${d}{display:block}
.playfield[data-aim="${d}"] .polar-night [data-swipe="${d}"]{background:#ffe081}
@media(hover:hover){.playfield:not([data-aim]) .polar-night:has([data-swipe="${d}"]:hover) .pn-aim-${d}{display:block}}
`).join('')}
@media(hover:hover){.polar-night .pn-button:enabled:hover{background:#ffe7a0;border-color:#ffd773;box-shadow:0 4px #c37441,0 6px #102240}}
.polar-night .pn-curtain{animation:pn-ripple 6s ease-in-out infinite alternate}
.polar-night .pn-spark{animation:pn-shimmer 2.5s ease-in-out infinite alternate}
.polar-night .pn-bob{animation:pn-bob 2s ease-in-out infinite}
.polar-night .pn-beacon{animation:pn-beacon 1.55s ease-in-out infinite alternate}
.polar-night .pn-trace{animation:pn-trace .8s linear infinite}
.polar-night .pn-glide{animation:pn-glide var(--slide) cubic-bezier(.25,.05,.26,1) both}
.polar-night .pn-track{animation:pn-track calc(var(--slide) + 180ms) ease-out both}
.polar-night .pn-hop{animation:pn-hop 300ms ease-in var(--slide) both}
.polar-night .pn-yield{animation:pn-yield var(--slide) ease-out both}
.polar-night .pn-arrive{animation:pn-arrive .24s ease-out calc(var(--slide) + 110ms) both}
.polar-night .pn-walk{animation:pn-walk .38s ease-in-out var(--slide) both}
.polar-night .pn-win{animation:pn-win .9s ease-out calc(var(--slide) + .2s) both;transform-origin:269px 240px}
@keyframes pn-ripple{to{transform:translate(35px,-13px) skewX(-6deg)}}
@keyframes pn-shimmer{from{opacity:.15}to{opacity:1}}
@keyframes pn-bob{0%,100%{transform:rotate(-3deg)}50%{transform:translateY(-2px) rotate(3deg)}}
@keyframes pn-beacon{from{opacity:.55}to{opacity:1}}
@keyframes pn-trace{to{stroke-dashoffset:-28}}
@keyframes pn-glide{from{transform:translate(var(--dx),var(--dy))}to{transform:translate(0,0)}}
@keyframes pn-track{0%{opacity:0}36%{opacity:.9}100%{opacity:0}}
@keyframes pn-hop{0%{opacity:1;transform:translateY(-2px)}47%{transform:translateY(-32px) rotate(-16deg) scale(.85);opacity:1}100%{transform:translate(var(--seat),-8px) scale(.42);opacity:0}}
@keyframes pn-yield{0%{transform:none}32%,68%{transform:translate(var(--aside-x),var(--aside-y)) rotate(-18deg) scale(.83)}100%{transform:none}}
@keyframes pn-arrive{0%{opacity:0;transform:scale(.2)}68%{opacity:1;transform:scale(1.18)}100%{opacity:1;transform:scale(1)}}
@keyframes pn-walk{0%{opacity:1}25%{transform:translateY(-8px) rotate(-15deg)}52%{transform:translateY(-10px) rotate(16deg)}100%{transform:translate(var(--door),-19px) scale(.25);opacity:0}}
@keyframes pn-win{0%{opacity:0;transform:scale(.5)}100%{opacity:1;transform:scale(1)}}
@media(prefers-reduced-motion:reduce){.polar-night *{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
</style>`;
