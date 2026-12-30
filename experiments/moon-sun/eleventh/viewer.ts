import { comparePond } from '../eighth/compare';
import { prepare } from './prepare';
import { effects, mask } from './study';

comparePond({controls,prepare});

function controls(redraw:()=>void) {
  const all=(1<<effects.length)-1;
  let saved=all;
  const bar=document.getElementById('editions')!;
  const sizes=document.createElement('div');
  sizes.id='resolution';
  sizes.role='group';
  sizes.ariaLabel='逻辑分辨率';
  sizes.innerHTML='<span>分辨率 <kbd>R</kbd></span>';
  bar.before(sizes);
  document.getElementById('fixedSize')!.hidden=true;
  const style=document.createElement('style');
  style.textContent=`
    main{container-type:inline-size}
    header{gap:8px}header .brand svg{width:48px}header h1{font-size:22px}
    #resolution{display:flex;align-items:center;color:var(--mute);font-size:13px}
    #resolution span{margin-right:9px}#resolution kbd{color:var(--jade)}
    #resolution button{font:600 13px/1.5 Consolas,monospace;padding:7px 9px}
    #resolution button+button{margin-left:-1px}#resolution button:is(:hover,:focus-visible,[aria-pressed=true]){z-index:1}
    #editions{gap:4px;flex-wrap:wrap;justify-content:flex-end}
    #editions button{padding:6px 10px;letter-spacing:0;font-size:14px;font-weight:600}
    #editions #original,#editions #all{color:var(--gold)}
    #editions #original[aria-pressed=true],#editions #all[aria-pressed=true]{color:var(--ink)}
    #editions .effect[aria-pressed=true]{background:#20423f;color:#a5f0d9;border-color:#60ac9e}
    #editions .effect[aria-pressed=true] b{color:#a5f0d9}
    #editions b{font:12px Consolas,monospace;color:var(--mute);margin-right:6px}
    #editions #switch{margin-left:8px;border-color:var(--gold);min-width:80px}
    #editions #switch:hover{background:var(--gold);color:var(--ink)}
    #editions #original{margin-right:4px}
    #editions #all{margin-left:4px}#editions button[aria-pressed=true]:not(.effect) b{color:var(--ink)}
    #touchHint{display:none}
    @media(max-width:1140px){main{width:min(100% - 24px,max(740px,calc((100dvh - 286px)*16/9)))}}
    @container(max-width:1320px){#editions{width:100%}#editions button{flex:1;padding-inline:5px}}
    @container(max-width:790px){
      #editions{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
      #editions button,#editions #original,#editions #all,#editions #switch{font-size:12px;min-width:0;padding:5px 1px;margin:0}
      #editions b,#keyboardHint,#resolution kbd{display:none}#touchHint{display:block}
      footer{justify-content:center;text-align:center}header small{font-size:10px}
      header h1{font-size:19px;letter-spacing:.06em}header .brand svg{width:38px}
    }
    @container(max-width:560px){
      #resolution{width:100%;font-size:12px}#resolution span{margin-right:6px}
      #resolution button{flex:1;font-size:12px;padding:6px 1px;word-spacing:-.25em}
    }
  `;
  document.head.append(style);
  document.title='森林池塘 · 五种像素画法';
  document.querySelector('header small')!.textContent='PIXEL WORLD';
  document.querySelector('header h1')!.textContent='森林池塘';
  document.getElementById('keys')!.innerHTML='<span id="keyboardHint">点击叠加或关闭　·　1–5 单看　·　0 原稿　·　6 全开　·　C 对照</span><span id="touchHint">先选第八批，再点一项单看，继续点可叠加</span>';
  bar.ariaLabel='选择画法，单击叠加或关闭';
  function button(id:string,label:string,tip:string,click:()=>void,shortcut?:number) {
    const b=document.createElement('button');
    b.id=id;
    b.title=tip;
    b.setAttribute('aria-label',label);
    if(shortcut!==undefined) {
      const num=document.createElement('b');
      num.textContent=String(shortcut);
      b.append(num);
    }
    b.append(label);
    b.onclick=click;
    bar.append(b);
    return b;
  }
  const original=button('original','第八批','回到第八批原稿',()=>set(0),0);
  const switches=effects.map(([id,label,tip],i)=>{
    const b=button(id,label,tip+`。按 ${i+1} 单看`,()=>set(mask.value^(1<<i)),i+1);
    b.className='effect';
    return b;
  });
  const combined=button('all','全开','同时开启五项',()=>set(all),6);
  const swap=()=>set(mask.value ? 0 : saved);
  const toggle=button('switch','看原稿','与上次选择的组合切换（C）',swap);
  function reflect() {
    original.ariaPressed=String(mask.value===0);
    combined.ariaPressed=String(mask.value===all);
    switches.forEach((b,i)=>b.ariaPressed=String(!!(mask.value&(1<<i))));
    toggle.textContent=mask.value ? '看原稿' : '看试作';
    toggle.ariaLabel=toggle.textContent;
  }
  function set(value:number) {
    if (mask.value===value) return;
    mask.value=value;
    if(value) saved=value;
    reflect();
    redraw();
  }
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') swap();
    if(/^Digit[0-6]$/.test(e.code)) {
      const i=Number(e.code.slice(-1));
      set(i===0 ? 0 : i===6 ? all : 1<<(i-1));
    }
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{
    if (!e.persisted) window.removeEventListener('keydown',shortcut);
  });
  reflect();
  return sizes;
}
