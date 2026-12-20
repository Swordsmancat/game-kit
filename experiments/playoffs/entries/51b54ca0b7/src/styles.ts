export const styles = `<style>
.playfield .fl-field{
  position:absolute;inset:0;display:block;overflow:hidden;
  font-family:system-ui,'Microsoft YaHei',sans-serif;user-select:none;
  -webkit-user-select:none;touch-action:manipulation;pointer-events:none;
}
.playfield .fl-choice{cursor:pointer;outline:none;pointer-events:all}
.playfield .fl-painted{pointer-events:none}
.playfield .fl-choice .fl-painted{transition:translate .12s ease}
.playfield .fl-choice:hover .fl-painted,.playfield .fl-choice:focus-visible .fl-painted{translate:0 -3px}
.playfield .fl-choice:hover .fl-rim,.playfield .fl-choice:focus-visible .fl-rim{
  stroke:#f26932;stroke-width:5;fill:#fffac1;
}
.playfield .fl-choice:active .fl-painted{translate:0 3px}
.playfield .fl-choice:focus-visible .fl-rim{stroke:#16467d}
.playfield .fl-scroll .fl-painted{animation:fl-downhill .46s cubic-bezier(.21,.72,.23,1) backwards}
.playfield .fl-roll{animation:fl-glide .54s cubic-bezier(.27,.52,.24,1) backwards}
.playfield .fl-roll .fl-tumble{animation:fl-tumble .54s cubic-bezier(.3,.5,.26,1) backwards}
.playfield .fl-breathe{animation:fl-breathe 2.9s ease-in-out infinite}
.playfield .fl-duck .fl-horns{animation:fl-hide .56s ease}
.playfield .fl-spray{
  stroke-dasharray:490;opacity:0;animation:fl-arc .55s ease-out;
}
.playfield .fl-chip,.playfield .fl-puff{opacity:0;animation:fl-burst .32s .23s ease-out}
.playfield .fl-pickup{opacity:0;animation:fl-catch .4s .17s ease-out}
.playfield .fl-grow{animation:fl-grow .31s .24s ease-out backwards}
.playfield .fl-shed{opacity:0;animation:fl-shed .24s ease-out}
.playfield .fl-flake{animation:fl-flake 4.4s linear infinite}
.playfield .fl-float{animation:fl-float 2.1s ease-in-out infinite}
@keyframes fl-downhill{
  0%{transform:translate(var(--shift),var(--up)) scale(var(--shrink));opacity:.68}
  100%{transform:none;opacity:1}
}
@keyframes fl-glide{
  0%{transform:translate(var(--dx),0)}
  64%{transform:translate(0,-4px)}
  87%{transform:translate(0,3px)}
  100%{transform:none}
}
@keyframes fl-tumble{
  0%{transform:scale(var(--ratio)) rotate(var(--spin))}
  55%{transform:scale(.83) rotate(15deg)}
  75%{transform:scale(1.1,.88) rotate(-5deg)}
  100%{transform:none}
}
@keyframes fl-breathe{
  0%,100%{transform:none}
  50%{transform:translateY(-2px) scale(.993,1.02)}
}
@keyframes fl-hide{
  0%,100%{transform:none}
  30%,70%{transform:translateY(24px) scale(.8)}
}
@keyframes fl-arc{
  0%{stroke-dashoffset:490;opacity:0}
  10%{opacity:1}
  64%{stroke-dashoffset:0;opacity:1}
  100%{stroke-dashoffset:-80;opacity:0}
}
@keyframes fl-burst{
  0%{opacity:1;transform:translateY(-26px)}
  58%{opacity:1}
  100%{opacity:0;transform:translateY(calc(-1 * var(--burst))) scale(.65) rotate(122deg)}
}
@keyframes fl-catch{
  0%{transform:translateY(20px) scale(.5);opacity:0}
  30%{transform:translateY(-10px) scale(1.25);opacity:1}
  100%{transform:translateY(-38px) scale(.75);opacity:0}
}
@keyframes fl-grow{
  0%{transform:scale(0)}
  66%{transform:scale(1.25)}
  100%{transform:none}
}
@keyframes fl-shed{
  0%{opacity:1;transform:none}
  100%{opacity:0;transform:scale(.25) translateY(22px)}
}
@keyframes fl-flake{
  0%{transform:translate(8px,-22px);opacity:0}
  32%,72%{opacity:.88}
  100%{transform:translate(-10px,18px);opacity:0}
}
@keyframes fl-float{
  0%,100%{transform:rotate(-4deg)}
  50%{transform:translateY(-3px) rotate(4deg)}
}
@media (prefers-reduced-motion:reduce){
  .playfield .fl-field *{animation:none!important;transition:none!important}
  .playfield .fl-choice .fl-painted{translate:none!important}
}
</style>`
