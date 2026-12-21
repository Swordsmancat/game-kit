export const style = `
.bun-shop{--bg:#311b36;--main:#ffc868;--hot:#fa7972;--alt:#91d9cc;--ink:#311b36;position:relative;overflow:hidden;width:800px;height:560px;background:var(--bg);color:#fff2d7;font:800 16px/1.15 'Microsoft YaHei','PingFang SC',sans-serif;isolation:isolate;user-select:none;touch-action:none}
.bun-shop svg{display:block;pointer-events:none;overflow:visible;font:inherit}
.bun-shop svg text{font-family:inherit;font-weight:800;letter-spacing:0}
.bun-shop .bun-layer{position:absolute;inset:0;pointer-events:none}
.bun-shop button,.bun-shop .bun-prop{all:unset;display:block;box-sizing:border-box;position:absolute;z-index:2;border-radius:18px;font:inherit;letter-spacing:0;touch-action:none}
.bun-shop .bun-prop{pointer-events:none}
.bun-shop button[data-drag]{cursor:grab}
.bun-shop button[data-drag]:hover:not([aria-hidden]) svg{transform:translateY(-3px)}
.bun-shop button:focus-visible{outline:3px solid #fff2d7;outline-offset:-4px}
.bun-shop button[data-chosen]{opacity:.52;outline:3px dashed var(--main);outline-offset:-4px}
.bun-shop button[data-drop]{pointer-events:none;z-index:1;visibility:hidden}
.bun-shop button[data-drop][data-eligible]{pointer-events:auto;z-index:5;visibility:visible;cursor:pointer;box-shadow:inset 0 0 0 3px var(--alt),inset 0 0 22px #91d9cc4d}
.bun-shop button[data-eligible]:is(:hover,:focus-visible,[data-over]){box-shadow:inset 0 0 0 4px var(--alt),0 0 12px var(--alt)}
.bun-shop .bun-try,.bun-shop .next-moon{opacity:0}
.bun-shop:has([data-eligible]:is(:hover,:focus-visible,[data-over])) :is(.bun-current,.bun-oven:not([aria-hidden]),.bun-endbeat){visibility:hidden}
.bun-shop:has([data-eligible]:is(:hover,:focus-visible,[data-over])) .next-moon{opacity:1;animation:bun-glow .55s infinite alternate}
.bun-shop button[aria-hidden] svg{transform:scale(1.07);filter:drop-shadow(2px 7px 3px #311b3690)}
.bun-shop:has([data-over]) button[aria-hidden] svg{opacity:.28}
.bun-shop button[aria-hidden] svg text{display:none}
.bun-shop .bun-flicker,.bun-shop .bun-smoke,.bun-shop .bun-receive,.bun-shop .bun-stamp,.bun-shop .bun-lift{transform-box:fill-box;transform-origin:center bottom}
.bun-shop .bun-flicker{animation:bun-flare .54s ease-in-out infinite alternate}
.bun-shop .bun-smoke{animation:bun-smoke .65s ease-out infinite}
.bun-shop .bun-lift{animation:bun-lift .18s ease-out both}
.bun-shop .bun-receive{animation:bun-hop .34s .53s both}
.bun-shop .bun-stamp{animation:bun-stamp .19s .55s both}
.bun-shop .bun-endbeat{animation:bun-hide .22s step-end both}
.bun-shop .bun-after,.bun-shop .bun-oven:not([aria-hidden]).bun-settle{animation:bun-show .22s step-end both}
.bun-shop .bun-reload{animation:bun-reload .14s var(--refill) both}
.bun-shop .bun-air{z-index:6}
.bun-shop .bun-fly{animation:bun-flight .43s .21s both}
.bun-shop .bun-burn{animation:bun-hide .72s step-end both}
.bun-shop .bun-crumble{animation:bun-crumble .2s .21s both}
.bun-shop .bun-crumb{animation:bun-crumb .32s .32s both}
@keyframes bun-flare{to{transform:scaleY(.82)}}
@keyframes bun-glow{to{opacity:.46}}
@keyframes bun-smoke{from{opacity:.3}to{transform:translateY(-10px)}}
@keyframes bun-lift{to{transform:translateY(-8px)}}
@keyframes bun-hide{to{visibility:hidden;opacity:0}}
@keyframes bun-show{from{opacity:0}to{opacity:1}}
@keyframes bun-reload{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
@keyframes bun-hop{0%,100%{transform:none}50%{transform:translateY(-8px) rotate(-5deg)}}
@keyframes bun-stamp{from{opacity:0;transform:scale(1.6) rotate(11deg)}}
@keyframes bun-flight{0%{opacity:0;transform:translate(0,0)}2%{opacity:1}53%{opacity:1;transform:translate(var(--mx),-222px) scale(.83)}95%{opacity:1}100%{opacity:0;transform:translate(var(--dx),-194px) scale(.5)}}
@keyframes bun-crumble{0%{opacity:0}2%{opacity:1}100%{opacity:0;transform:scale(.26) rotate(18deg)}}
@keyframes bun-crumb{0%{opacity:0}5%{opacity:1}100%{opacity:0;transform:translateY(36px) scale(1.7)}}
`;
