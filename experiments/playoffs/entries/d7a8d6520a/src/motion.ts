export const motion = `
.mb-sky{position:relative;width:800px;height:560px;overflow:hidden;isolation:isolate;font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:var(--bg);user-select:none}
.mb-sky svg{display:block;pointer-events:none}
.mb-sky text{font-family:inherit;letter-spacing:1.5px;font-weight:650}
.mb-sky .mb-tap{position:absolute;display:block;width:58px;height:58px;min-width:0;min-height:0;padding:0;margin:0;background:transparent;border:0;border-radius:50%;box-shadow:none;outline:none;clip-path:circle(50%);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.mb-sky .mb-tap:focus-visible{box-shadow:inset 0 0 0 3px var(--ink)}
.mb-sky .mb-preview{opacity:0;transition:opacity 60ms}
.mb-sky .mb-point{transition:transform 80ms}
.mb-sky .mb-trace{animation:mb-trace .45s linear infinite}
.mb-sky .mb-dotted{animation:mb-trace 1.8s linear infinite}
.mb-sky .mb-tighten{animation:mb-tension .15s ease-out both}
.mb-sky .mb-pull{animation:mb-tension .15s ease-in reverse both}
.mb-sky .mb-land{animation:mb-land .15s ease-out both}
.mb-sky .mb-spark{animation:mb-spark .28s .12s ease-out both}
.mb-sky .mb-bloom{animation:mb-open .3s cubic-bezier(.2,.65,.3,1.18) both}
.mb-sky .mb-fold{animation:mb-open .27s ease-in reverse both}
.mb-sky .mb-spread{animation:mb-spread .31s ease-out both;stroke-dasharray:1 1}
.mb-sky .mb-flutter{animation:mb-flutter .63s .32s ease-in-out 2}
.mb-sky.mb-over .mb-dotted{animation:none}
@keyframes mb-trace{to{stroke-dashoffset:-20}}
@keyframes mb-tension{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes mb-land{from{transform:translate(var(--dx),var(--dy))}to{transform:translate(0,0)}}
@keyframes mb-spark{0%{opacity:0}20%{opacity:1}100%{opacity:0;transform:scale(2.2)}}
@keyframes mb-open{0%{transform:scale(.04);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes mb-spread{0%{stroke-dashoffset:1;opacity:1}72%{stroke-dashoffset:0;opacity:.65}100%{stroke-dashoffset:0;opacity:0}}
@keyframes mb-flutter{0%,100%{transform:scale(1)}48%{transform:scale(.74,1.04)}}
`;

export function pressStyle(to: number) {
  const press = `.mb-sky:has(.mb-pick${to}:active)`;
  return `${press} .mb-star${to}{transform:scale(1.37)}${press} .mb-to${to}{opacity:1}`;
}
