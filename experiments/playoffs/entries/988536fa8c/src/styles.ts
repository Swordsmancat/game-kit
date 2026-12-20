export const styles = `<style>
.playfield .sn-scene {
  position:absolute;inset:0;display:block;overflow:hidden;user-select:none;
  font-family:system-ui,"Microsoft YaHei",sans-serif;font-weight:800;
  font-variant-numeric:tabular-nums;background:var(--bg);
}
.playfield .sn-printed,.playfield .sn-outline {paint-order:stroke fill}
.playfield .sn-printed {fill:#173650;stroke:#ecfcff;stroke-width:6}
.playfield .sn-outline {stroke:#1b3b58;stroke-width:6}
.playfield .sn-choice {cursor:pointer;outline:none;touch-action:manipulation}
.playfield .sn-choice .sn-mark {transition:transform 110ms ease-out}
.playfield .sn-choice:is(:hover,:focus-visible) .sn-mark {transform:translateY(-3px) scale(1.04)}
.playfield .sn-choice:active .sn-mark {transform:translateY(3px) scale(.98)}
.playfield .sn-choice:is(:hover,:focus-visible) .sn-edging {stroke:#f07143;stroke-width:82}
.playfield .sn-choice:focus-visible .sn-mark {filter:drop-shadow(0 0 5px #fff)}
.playfield .sn-dust {animation:sn-drift 5.5s ease-in-out infinite alternate}
.playfield .sn-breathe {animation:sn-breathe 2.35s ease-in-out infinite}
.playfield .sn-scarf {transform-origin:-31px 20px;animation:sn-flap 1.2s ease-in-out infinite alternate}
.playfield .sn-blink {transform-origin:0 -7px;animation:sn-blink 4.2s infinite}
.playfield .sn-replay {animation:sn-veil .84s linear both;pointer-events:none}
.playfield .sn-wake {stroke-dasharray:1;animation:sn-trail .48s linear both}
.playfield .sn-rolling {animation:sn-roll .48s linear both}
.playfield .sn-pass {animation:sn-roll .48s linear, sn-leap .27s ease-in .48s forwards}
.playfield .sn-fall {animation:sn-roll .48s linear, sn-drop .27s ease-in .48s forwards}
.playfield .sn-stuck {animation:sn-roll .48s linear, sn-stop .27s ease-out .48s forwards}
.playfield .sn-spray {animation:sn-splash .32s ease-out .46s both}
@keyframes sn-drift {from{transform:translate(9px,-10px)}to{transform:translate(-13px,15px)}}
@keyframes sn-breathe {50%{transform:translateY(-2px) rotate(-3deg)}}
@keyframes sn-flap {to{transform:rotate(9deg)}}
@keyframes sn-blink {0%,93%,98%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes sn-veil {0%,78%{opacity:1}100%{opacity:0;visibility:hidden}}
@keyframes sn-trail {from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes sn-roll {
  0%{transform:translate(103px,242px) rotate(0) scale(var(--sn-from))}
  31%{transform:translate(234px,var(--sn-mid)) rotate(135deg) scale(var(--sn-half))}
  55%{transform:translate(372px,calc(var(--sn-mid) * .87 + 35px)) rotate(245deg) scale(var(--sn-to))}
  78%{transform:translate(470px,294px) rotate(310deg) scale(var(--sn-to))}
  100%{transform:translate(586px,var(--sn-rise)) rotate(367deg) scale(var(--sn-to))}
}
@keyframes sn-leap {
  from{transform:translate(586px,var(--sn-rise)) rotate(367deg) scale(var(--sn-to))}
  28%{transform:translate(598px,296px) rotate(371deg) scale(var(--sn-to)) scaleY(.87)}
  to{transform:translate(756px,268px) rotate(455deg) scale(var(--sn-to))}
}
@keyframes sn-stop {
  from{transform:translate(586px,var(--sn-rise)) rotate(367deg) scale(var(--sn-to))}
  27%{transform:translate(586px,295px) rotate(362deg) scale(var(--sn-to)) scaleX(.9)}
  to{transform:translate(545px,303px) rotate(334deg) scale(var(--sn-to))}
}
@keyframes sn-drop {
  from{transform:translate(586px,var(--sn-rise)) rotate(367deg) scale(var(--sn-to))}
  to{transform:translate(586px,417px) rotate(421deg) scale(.17);opacity:.4}
}
@keyframes sn-splash {
  0%{opacity:0}12%{opacity:1}
  100%{opacity:0;transform:translate(var(--sn-x),var(--sn-y))}
}
@media (prefers-reduced-motion:reduce) {
  .playfield .sn-scene * {animation:none!important;transition:none!important}
  .playfield .sn-replay {display:none}
}
</style>`
