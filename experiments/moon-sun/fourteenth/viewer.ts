import { comparePond } from '../eighth/compare';
import { prepare as prepareEleventh } from '../eleventh/prepare';
import { mask } from '../eleventh/study';
import { prepareSurfaces } from '../twelfth/surfaces';
import { prepareStrokes } from './strokes';

const effects=[
  ['coverage','像素归属','综合覆盖和部件优先级，只汇总同一可见面的光照'],
  ['palette','色板索引','合成后按材质选用固定色号'],
  ['clusters','像素簇','在连续表面上把孤立碎色并入周围色块'],
  ['stairs','轮廓台阶','沿实际投影方向整理轮廓折返'],
  ['strokes','像素笔触','统一雨圈、水纹、湿石高光和描边的宽度与明暗档位'],
] as const;
const base=511;
const all=(512<<effects.length)-1;
mask.value=all;
comparePond({initialIndex:2,controls,prepare(scene){
  prepareEleventh(scene);
  prepareSurfaces(scene.world,scene.grove);
  prepareStrokes(scene);
}});

function controls(redraw:()=>void) {
  const bar=document.getElementById('editions')!;
  bar.ariaLabel='第十四批，点击画法叠加或关闭';
  const sizes=document.createElement('div');
  sizes.id='resolution';
  sizes.role='group';
  sizes.ariaLabel='逻辑分辨率';
  const presets=document.createElement('div');
  presets.id='presets';
  presets.role='group';
  presets.ariaLabel='同帧对照';
  bar.before(sizes,presets);
  document.title='第十四批 · 森林池塘高清像素对照';
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　14';
  document.querySelector('h1')!.textContent='森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.innerHTML='<span id="keysDesktop">点击叠加或关闭　·　1–5 单看一项　·　C 切换　·　R 换分辨率</span><span id="keysTouch">点击画法叠加或关闭</span>';
  const style=document.createElement('style');
  style.textContent=`
    main{padding-block:8px;container-type:inline-size}header{padding:0 0 8px;gap:7px}
    header .brand svg{width:46px}header h1{font-size:21px}header small{letter-spacing:.14em}
    #resolution,#presets{display:flex;align-items:center}#presets{gap:5px}
    #resolution button{font:600 13px/1.5 Consolas,monospace;padding:7px 10px}
    #resolution button+button{margin-left:-1px}#resolution button:is(:hover,:focus-visible,[aria-pressed=true]){z-index:1}
    #presets button,#editions button{font-size:14px;font-weight:600;padding:6px 12px;letter-spacing:0}
    #presets button[aria-pressed=true]{background:var(--gold);border-color:var(--gold)}
    #switch{color:var(--gold);border-color:var(--gold);min-width:9em}#switch:hover{color:var(--ink);background:var(--gold)}
    #editions{width:100%;margin:0;display:grid;grid-template-columns:repeat(5,1fr);gap:5px}
    #editions button{color:var(--mute)}#editions button:hover{border-color:var(--fg)}
    #editions button[aria-pressed=true]{color:#b0f0dc;background:#1c403f;border-color:#5ea395}
    header b{font:13px Consolas,monospace;margin-right:8px}#keysTouch{display:none}
    @container(max-width:920px){#presets{width:100%}#presets button{flex:1}#editions button{padding-inline:3px;font-size:13px}}
    @container(max-width:560px){header b,#keysDesktop{display:none}#keysTouch{display:inline}
      header .brand svg{width:38px}header h1{font-size:19px}#resolution{width:100%}
      #resolution button{flex:1;letter-spacing:-.04em;font-size:12px;padding:7px 0}
      #switch{min-width:7em}#editions{gap:3px}#editions button,#presets button{font-size:12px;padding:8px 0}
      footer{justify-content:center;text-align:center}}
  `;
  document.head.append(style);
  let saved=all;
  function button(parent:HTMLElement,id:string,key:string,label:string,title:string,click:()=>void) {
    const b=document.createElement('button');
    b.id=id; b.title=title; b.ariaLabel=label;
    const hint=document.createElement('b');
    hint.textContent=key;
    b.append(hint,label);
    b.onclick=click;
    parent.append(b);
    return b;
  }
  const original=button(presets,'original','0','第十二批','原版九项全开',()=>set(base));
  const combined=button(presets,'all','6','第十四批全开','在第十二批上叠加五项',()=>set(all));
  const toggle=button(presets,'switch','C','对照第十二批','切换第十二批和上一次选择',()=>set(mask.value===base?saved:base));
  const switches=effects.map(([id,label,title],i)=>button(bar,id,String(i+1),label,
    `${title}。按 ${i+1} 只加这一项`,()=>set(mask.value^(512<<i))));
  function reflect() {
    original.ariaPressed=String(mask.value===base);
    combined.ariaPressed=String(mask.value===all);
    switches.forEach((b,i)=>b.ariaPressed=String(!!(mask.value&(512<<i))));
    const label=mask.value===base?'返回组合':'对照第十二批';
    toggle.lastChild!.textContent=label;
    toggle.ariaLabel=label;
  }
  function set(value:number) {
    if(mask.value===value) return;
    mask.value=value;
    if(value!==base) saved=value;
    reflect();
    redraw();
  }
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') toggle.click();
    if(/^Digit[0-6]$/.test(e.code)) {
      const n=Number(e.code.slice(-1));
      set(n===0 ? base : n===6 ? all : base|(512<<(n-1)));
    }
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{if(!e.persisted) window.removeEventListener('keydown',shortcut);});
  reflect();
  return sizes;
}
