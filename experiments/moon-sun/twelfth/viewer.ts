import { comparePond } from '../eighth/compare';
import { prepare as prepareEleventh } from '../eleventh/prepare';
import { effects, mask } from '../eleventh/study';
import { prepareSurfaces } from './surfaces';

const additions=[
  ['priority','部件优先','优先保留关键部件的细节'],
  ['blocks','物体色块','按物体归并颜色'],
  ['lines','线条规整','整理轮廓的像素台阶'],
  ['materials','材质笔触','按材质区分表面笔触'],
] as const;
const eleven=(1<<effects.length)-1;
const all=(1<<(effects.length+additions.length))-1;
mask.value=all;
comparePond({
  controls,
  prepare(scene) {
    prepareEleventh(scene);
    prepareSurfaces(scene.world,scene.grove);
  },
});

function controls(redraw:()=>void) {
  let saved=all;
  const bar=document.getElementById('editions')!;
  bar.ariaLabel='点击画法可叠加或关闭';
  function group(id:string,label:string) {
    const row=document.createElement('div');
    row.id=id;
    row.role='group';
    row.ariaLabel=label;
    return row;
  }
  const sizes=group('resolution','逻辑分辨率');
  sizes.innerHTML='<span>分辨率 <kbd>R</kbd></span>';
  const presets=group('presets','同帧对照');
  bar.before(sizes,presets);
  const base=group('base','第十一批画法');
  const extra=group('extra','第十二批新增画法');
  bar.append(base,extra);
  document.getElementById('fixedSize')!.hidden=true;
  document.title='森林池塘 · 九种像素画法';
  document.querySelector('header small')!.textContent='PIXEL WORLD';
  document.querySelector('header h1')!.textContent='森林池塘';
  document.getElementById('keys')!.innerHTML='<span id="keyboardHint">点击叠加或关闭　·　0 第八批　·　1–5 单看　·　6–9 在第十一批上加一项　·　C 对照第十一批</span><span id="touchHint">点画法开关叠加或关闭，点「对照」切回第十一批</span>';
  const style=document.createElement('style');
  style.textContent=`
    main{container-type:inline-size;padding-block:8px}
    header{padding:0 0 8px;gap:6px}header .brand svg{width:46px}header h1{font-size:21px}
    #resolution,#presets,#base,#extra{display:flex;align-items:center;gap:4px}
    #resolution{gap:0;color:var(--mute);font-size:13px}#resolution span{margin-right:8px}
    #resolution kbd{color:var(--jade)}#resolution button{font:600 13px/1.5 Consolas,monospace;padding:7px 9px}
    #resolution button+button{margin-left:-1px}#resolution button:is(:hover,:focus-visible,[aria-pressed=true]){z-index:1}
    #presets button,#editions button{padding:6px 10px;letter-spacing:0;font-size:14px;font-weight:600}
    #presets button[aria-pressed=true]{background:var(--gold);border-color:var(--gold)}
    #switch{border-color:var(--gold);color:var(--gold);min-width:9em}#switch:hover{background:var(--gold);color:var(--ink)}
    #editions{width:100%;margin:0;gap:12px}#base{flex:5}#extra{flex:4}
    #editions button{flex:auto;color:var(--mute)}#editions button:hover{border-color:var(--fg)}
    #editions button[aria-pressed=true]{background:#20423f;color:#a5f0d9;border-color:#60ac9e}
    #editions #extra button[aria-pressed=true]{background:#443627;color:#ffda9e;border-color:#ce9c5d}
    header b{font:12px Consolas,monospace;margin-right:6px}#touchHint{display:none}
    @container(max-width:990px){
      #presets{width:100%}#presets button{flex:1}#editions button{padding-inline:4px;font-size:13px}
    }
    @container(max-width:795px){
      #editions{gap:5px}#base,#extra{flex-basis:100%}#editions button{padding:7px 1px}
      footer{justify-content:center;text-align:center}header small{font-size:10px}
      header h1{font-size:19px;letter-spacing:.06em}header .brand svg{width:38px}
    }
    @container(max-width:560px){
      header b,#keyboardHint,#resolution kbd{display:none}#touchHint{display:block}
      #resolution{width:100%;font-size:12px}#resolution span{margin-right:6px}
      #resolution button{flex:1;font-size:12px;padding:7px 1px;word-spacing:-.25em}
      #presets button,#editions button{font-size:12px;padding:8px 1px}#switch{min-width:6.6em}
    }
  `;
  document.head.append(style);
  function button(row:HTMLElement,id:string,label:string,tip:string,click:()=>void,key?:string) {
    const b=document.createElement('button');
    b.id=id;
    b.title=tip;
    b.ariaLabel=label;
    if(key) {
      const hint=document.createElement('b');
      hint.textContent=key;
      b.append(hint);
    }
    b.append(label);
    b.onclick=click;
    row.append(b);
    return b;
  }
  const original=button(presets,'original','第八批','关闭全部画法',()=>set(0),'0');
  const reference=button(presets,'eleven','第十一批','只开第十一批的五项',()=>set(eleven));
  const combined=button(presets,'all','九项全开','开启第十二批全部画法',()=>set(all));
  const toggle=button(presets,'switch','对照第十一批','第十一批和上次组合切换（C）',()=>set(mask.value===eleven ? saved : eleven),'C');
  const switches=[...effects,...additions].map(([id,label,tip],i)=>{
    const bit=1<<i;
    const added=i>=effects.length;
    const key=String(i+1);
    const hint=added ? '在第十一批上只加此项' : '单看此项';
    const b=button(added ? extra : base,id,label,`${tip}。按 ${key} ${hint}`,()=>set(mask.value^bit),key);
    b.className='effect';
    return b;
  });
  function reflect() {
    original.ariaPressed=String(mask.value===0);
    reference.ariaPressed=String(mask.value===eleven);
    combined.ariaPressed=String(mask.value===all);
    switches.forEach((b,i)=>b.ariaPressed=String(!!(mask.value&(1<<i))));
    const label=mask.value===eleven ? '返回组合' : '对照第十一批';
    toggle.lastChild!.textContent=label;
    toggle.ariaLabel=label;
  }
  function set(value:number) {
    if(mask.value===value) return;
    mask.value=value;
    if(value!==eleven) saved=value;
    reflect();
    redraw();
  }
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') toggle.click();
    if(/^Digit[0-9]$/.test(e.code)) {
      const n=Number(e.code.slice(-1));
      set(n===0 ? 0 : (1<<(n-1)) | (n>effects.length ? eleven : 0));
    }
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{
    if (!e.persisted) window.removeEventListener('keydown',shortcut);
  });
  reflect();
  return sizes;
}
