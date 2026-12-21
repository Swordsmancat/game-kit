import type { Garden,Season } from './core/garden';
import { accents,icon,sheet } from './paint';

const glyphs={
  undo:'M9 6 4 11 9 16 M4 11H14 Q21 11 20 16 Q19 21 11 20',
  restart:'M4 4V10H10 M4 10A8 8 0 1 1 5 17',
  sound:'M3 9H7L13 4V20L7 15H3Z M16 9Q19 12 16 15M19 6Q25 12 19 18',
  muted:'M3 9H7L13 4V20L7 15H3Z M16 10L21 15 M21 10L16 15',
  sky:'M18 13A8 8 0 1 1 11 4Q9 14 18 13Z M18 2V8 M15 5H21',
  seal:'M9 3H15 V8 Q25 16 16 21 H8 Q-1 16 9 8 Z M8 6 H16 M5 14Q8 12 12 14 T19 14',
  open:'M4 21L5 15 17 3Q20 1 22 6 L10 18Z M5 15L10 18 M14 6L19 10',
};
export function glyph(name:keyof typeof glyphs) {
  return `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[name]}"/></svg>`;
}
const labels=['春 · 樱花','夏 · 青叶','秋 · 红枫','冬 · 霜雪'];
const style=document.createElement('style');
style.textContent=`
html,body,#app{margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;user-select:none;background:#061727}
#garden{position:absolute;left:50%;top:50%;margin:-280px -400px;width:800px;height:560px;overflow:hidden;font:16px 'Microsoft YaHei',sans-serif;color:#fff0cd}
canvas{display:block}#view{position:absolute;inset:0;width:800px;height:560px}
#panel{position:absolute;left:38px;top:42px;width:171px;transition:opacity .32s,transform .48s}
h1{font:700 38px/1.4 'STKaiti','KaiTi','SimSun',serif;letter-spacing:4px;margin:0;text-shadow:0 1px 24px #ffe5a340}
#filigree{display:flex;align-items:center;gap:10px;margin:7px 1px 16px;color:#e3b46c}
#filigree:before,#filigree:after{content:'';height:1px;flex:1;background:linear-gradient(90deg,#f6ca7700,#f6ca77)}#filigree:after{transform:rotate(180deg)}
p{font-size:15px;line-height:1.78;color:#c0dfd9;margin:0 0 20px;letter-spacing:.5px;text-align:center}
button{display:flex;align-items:center;justify-content:center;gap:6px;color:#f1e3bf;background:#0a2934dd;font:inherit;cursor:pointer;height:41px;box-sizing:border-box;border:1px solid #9ccfc657;border-radius:23px;min-width:41px;padding:0 12px;transition:background .2s,transform .2s,border-color .2s,opacity .2s}
button:hover:enabled{border-color:#f8d394;transform:translateY(-1px)}button:active:enabled{transform:scale(.95)}button:disabled{opacity:.47;cursor:default}button:focus-visible{outline:2px solid white;outline-offset:2px}
#paints button{width:100%;height:49px;margin-bottom:9px;gap:12px;padding:0 11px;justify-content:flex-start;letter-spacing:1px;font-weight:bold;color:var(--tint);border-radius:14px;background:linear-gradient(100deg,#163743dc,#0b222fde);box-shadow:inset 0 1px #e8fff712}
#paints canvas{width:39px;height:39px;filter:drop-shadow(0 2px 4px #06131980)}
#paints button[aria-pressed=true]{border-color:var(--tint);background:linear-gradient(110deg,color-mix(in srgb,var(--tint) 20%,#142935),#193945);box-shadow:0 0 15px #e4ffeb16,inset 0 0 0 3px #0b273688}
#paints button[aria-pressed=true]:after{content:'';width:7px;height:7px;background:var(--tint);transform:rotate(45deg);margin-left:auto;margin-right:4px}
#edit{display:flex;justify-content:space-between;margin:14px 0 13px}#edit button{font-size:15px;padding:0 7px;border:0;background:#061a249c}
#seal,#open{width:100%;background:linear-gradient(#ffdfa2,#e7b06a);box-shadow:0 5px 13px #00101744,inset 0 0 0 3px #ffedba70;border:1px solid #f5cc81;color:#382b23;letter-spacing:2px;font-size:17px;font-weight:bold;height:48px}
#sky,#sound,#open{position:absolute;top:24px;right:25px;font-size:15px}#sky{right:76px}#sound{padding:0}#open{width:132px;top:auto;bottom:29px;right:27px}
#garden.sealed #panel,#garden.sealed #sky,#garden:not(.sealed) #open{visibility:hidden;pointer-events:none;opacity:0;transform:translateX(-36px)}
`;
document.head.append(style);
const root=document.createElement('section');root.id='garden';document.querySelector('#app')!.append(root);
function button(id:keyof typeof glyphs,text:string) {
  return `<button id="${id}" data-testid="${id}">${glyph(id)}${text}</button>`;
}
root.innerHTML=`<div id="panel"><h1>瓶中四季</h1><div id="filigree"><svg width="32" height="12" fill="currentColor"><path d="M16 0Q17 5 22 6Q17 7 16 12Q15 7 10 6Q15 5 16 0M1 6L4 4L7 6L4 8ZM25 6L28 4L31 6L28 8Z"/></svg></div><p>在瓶中点按或拖出枝条<br>换个季节，从枝上续画</p><div id="paints"></div><div id="edit">${button('undo','撤回')}${button('restart','重来')}</div>${button('seal','封瓶欣赏')}</div>${button('sky','换天色')}${button('sound','')}${button('open','继续画')}`;
export const control=(id:string)=>root.querySelector<HTMLButtonElement>('#'+id)!;
export const paints=labels.map((label,i)=>{
  const el=document.createElement('button');el.dataset.testid='brush'+i;el.style.setProperty('--tint',accents[i]!);
  const ctx=sheet(40,40);icon(ctx,i as Season);el.append(ctx.canvas,label);root.querySelector('#paints')!.append(el);return el;
});
export const view=sheet();view.canvas.id='view';view.canvas.dataset.testid='bottle';root.prepend(view.canvas);
control('sound').ariaLabel='静音';
const hint=root.querySelector('p')!;
const firstHint=hint.innerHTML;
export function reflect(g:Garden) {
  root.classList.toggle('sealed',g.sealed);
  hint.innerHTML=g.branches.length?'换季接枝，四季同树<br>枝梢下的草地也会换季':firstHint;
  paints.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===g.brush)));
  control('undo').disabled=!g.branches.length;
  control('restart').disabled=!g.branches.length&&!g.sky&&!g.brush;
}
function fit(){root.style.transform=`scale(${Math.min(innerWidth/800,innerHeight/560)})`;}
window.addEventListener('resize',fit);fit();
