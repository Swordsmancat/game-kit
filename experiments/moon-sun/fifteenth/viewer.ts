import { comparePond } from '../eighth/compare';
import { prepare as prepareEleventh } from '../eleventh/prepare';
import { mask } from '../eleventh/study';
import { prepareSurfaces } from '../twelfth/surfaces';
import { prepareStrokes } from '../fourteenth/strokes';
import { prepareStructure } from './structure';

const effects=[
  ['regions','区域分色','按部件的结构划分明暗区域'],
  ['edges','边缘归属','让相邻面共用一条边，减少重复描线'],
  ['paths','整段轮廓','沿整段边线安排像素台阶'],
  ['detail','细节分级','按画面中的尺寸取舍细节'],
  ['anchor','笔触锚定','让笔触位置跟随部件，转镜观察变化'],
] as const;
const original=511, previous=16383, firstBit=previous+1;
const all=(firstBit<<effects.length)-1;
mask.value=all;
comparePond({initialIndex:2,controls,prepare(scene){
  prepareEleventh(scene);
  prepareSurfaces(scene.world,scene.grove);
  prepareStrokes(scene);
  prepareStructure(scene);
}});

function controls(redraw:()=>void) {
  const bar=document.getElementById('editions')!;
  bar.ariaLabel='第十五批，在第十四批上叠加或关闭画法';
  function group(id:string,label:string) {
    const el=document.createElement('div');
    el.id=id;
    el.role='group';
    el.ariaLabel=label;
    return el;
  }
  const sizes=group('resolution','逻辑分辨率');
  const presets=group('presets','同帧对照');
  const link=document.createElement('a');
  link.href='./compare.html';
  link.textContent='三图对照';
  bar.before(link,sizes,presets);
  document.title='第十五批 · 森林池塘高清像素对照';
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　15';
  document.querySelector('h1')!.textContent=new URLSearchParams(location.search).get('west')==='1'?'西岸局部':'森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.innerHTML='<span id="keysDesktop">点击叠加或关闭　·　1–5 单看一项　·　C 切换　·　R 换分辨率</span><span id="keysTouch">点击画法叠加或关闭</span>';
  const style=document.createElement('style');
  style.textContent=`
    main{padding-block:8px;container-type:inline-size}header{padding:0 0 8px;gap:7px}
    header .brand svg{width:46px}header h1{font-size:21px}header small{letter-spacing:.14em}header a{color:var(--jade);padding-block:7px}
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
    @container(max-width:1040px){#presets{width:100%}#presets button{flex:1}#editions button{padding-inline:3px;font-size:13px}}
    @container(max-width:560px){header b,#keysDesktop{display:none}#keysTouch{display:inline}
      header .brand svg{width:38px}header h1{font-size:19px}#resolution{width:100%}
      #resolution button{flex:1;letter-spacing:-.04em;font-size:12px;padding:7px 0}
      #switch{min-width:6.5em}#presets,#editions{gap:3px}#editions button,#presets button{font-size:12px;padding:8px 0}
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
  const twelve=button(presets,'original','0','第十二批','第十二批九项全开',()=>set(original));
  const fourteen=button(presets,'previous','7','第十四批','第十四批全开',()=>set(previous));
  const fifteen=button(presets,'all','6','第十五批全开','在第十四批上叠加五项',()=>set(all));
  const toggle=button(presets,'switch','C','对照第十四批','切换第十四批和上次的第十五批组合',()=>set(mask.value===previous?saved:previous));
  const switches=effects.map(([id,label,title],i)=>button(bar,id,String(i+1),label,
    `${title}。按 ${i+1} 只加这一项`,()=>set((mask.value|previous)^(firstBit<<i))));
  function reflect() {
    twelve.ariaPressed=String(mask.value===original);
    fourteen.ariaPressed=String(mask.value===previous);
    fifteen.ariaPressed=String(mask.value===all);
    switches.forEach((b,i)=>b.ariaPressed=String(!!(mask.value&(firstBit<<i))));
    const label=mask.value===previous?'返回组合':'对照第十四批';
    toggle.lastChild!.textContent=label;
    toggle.ariaLabel=label;
  }
  function set(value:number) {
    if(mask.value===value) return;
    mask.value=value;
    if(value>previous) saved=value;
    reflect();
    redraw();
  }
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return;
    switch(e.code) {
      case 'KeyC': toggle.click(); break;
      case 'Digit0': twelve.click(); break;
      case 'Digit7': fourteen.click(); break;
      case 'Digit6': fifteen.click(); break;
      default: if(/^Digit[1-5]$/.test(e.code)) set(previous|(firstBit<<(Number(e.code.slice(-1))-1)));
    }
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{if(!e.persisted) window.removeEventListener('keydown',shortcut);});
  reflect();
  return sizes;
}
