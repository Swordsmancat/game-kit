import { comparePond } from '../../eighth/compare';
import { mask } from '../../eleventh/study';
import { prepare as prepareEleventh } from '../../eleventh/prepare';
import { prepareSurfaces } from '../../twelfth/surfaces';
import { preparePaint } from './layer';

const old=511, fixtures=old|512, environment=fixtures|1024;
mask.value=environment;
comparePond({
  controls,
  prepare(scene) {
    prepareEleventh(scene);
    prepareSurfaces(scene.world,scene.grove);
    preparePaint(scene);
  },
});

function controls(draw:()=>void) {
  const bar=document.getElementById('editions')!;
  const resolution=document.createElement('div');
  resolution.id='resolution';
  resolution.className='row';
  resolution.role='group';
  resolution.ariaLabel='逻辑分辨率';
  const title=document.querySelector('header')!;
  const back=document.createElement('a');
  back.href='../index.html';
  back.textContent='看桥头岸灯';
  title.append(back);
  const options=document.createElement('div');
  options.id='options';
  options.className='row';
  options.append(resolution,bar);
  title.after(options);
  document.title='森林池塘 · Pixel B 实时移植';
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　第十三批';
  document.querySelector('header h1')!.textContent='森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.textContent='1–3 选画法　·　C 对照第十二批　·　R 换分辨率';
  const css=document.createElement('style');
  css.textContent=`
    main{container-type:inline-size;display:grid;grid-template-columns:1fr auto;padding-block:8px}
    main>*{grid-column:1/-1;min-width:0}#pool{width:100%}
    header{grid-column:1;justify-content:flex-start;gap:22px;padding:0 0 10px}
    header a{color:var(--jade);padding:6px 0}header h1{font-size:21px}.brand svg{width:46px}
    #options{grid-column:2;gap:16px;padding-bottom:10px}
    #resolution{gap:0}#resolution button{font:600 13px/1.6 Consolas,monospace;padding:7px 9px}
    #editions button{font-size:14px;padding:7px 12px;letter-spacing:0}
    @container(max-width:960px){header,#options{grid-column:1/-1;justify-content:space-between;gap:6px}}
    @container(max-width:680px){#options{justify-content:center}#resolution,#editions{width:100%;margin:0}
      #resolution button,#editions button{flex:1;font-size:12px;padding:8px 1px}footer{text-align:center;justify-content:center}
      header h1{font-size:18px}.brand svg{width:34px}header a{font-size:13px}}
  `;
  document.head.append(css);
  const modes=[['twelve','第十二批',old],['lamps','灯具与湿石',fixtures],['canal','全景适配',environment]] as const;
  const buttons=modes.map(([id,label,value])=>{
    const button=document.createElement('button');
    button.id=id;
    button.textContent=label;
    if(value===environment) button.title='按表面朝向调整灯光，加入桥头叶团与水面画法';
    button.ariaPressed=String(mask.value===value);
    button.onclick=()=>set(value);
    bar.append(button);
    return button;
  });
  let last=environment;
  function set(value:number) {
    if(value===mask.value) return;
    mask.value=value;
    if(value!==old) last=value;
    buttons.forEach((button,i)=>button.ariaPressed=String(modes[i]![2]===value));
    draw();
  }
  function keys(e:KeyboardEvent) {
    if(e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') set(mask.value===old?last:old);
    if(/^Digit[123]$/.test(e.code)) buttons[Number(e.code.slice(-1))-1]!.click();
  }
  window.addEventListener('keydown',keys);
  window.addEventListener('pagehide',e=>{ if(!e.persisted) window.removeEventListener('keydown',keys); });
  return resolution;
}
