import { comparePond } from '../eighth/compare';
import { prepare as prepareEleventh } from '../eleventh/prepare';
import { mask } from '../eleventh/study';
import { prepareSurfaces } from '../twelfth/surfaces';
import { prepareStrokes } from '../fourteenth/strokes';
import { prepareStructure } from '../fifteenth/structure';
import { baseline, complete, grouped, outline, spacing, shadows, layer } from './study';
import { groupSurfaces } from './planting';

const iso={yaw:Math.PI/4,elevation:Math.PI/6};
const twelve=511;
let regular=false, saved=complete;
mask.value=complete;
let reflect:()=>void;
comparePond({initialIndex:2,initialWeather:'sun',controls,
  get projection(){ return regular ? iso : undefined; },
  reset() {
    regular=false;
    mask.value=saved=complete;
    layer.value=0;
    reflect();
  },
  prepare(scene){
    prepareEleventh(scene);
    prepareSurfaces(scene.world,scene.grove);
    prepareStrokes(scene);
    prepareStructure(scene);
    groupSurfaces(scene.world);
  },
});

function controls(draw:(restoreAngles?:boolean)=>void) {
  document.title='森林池塘 · 第十六批投影与成组明暗';
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　16';
  document.querySelector('h1')!.textContent='森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.textContent='C 对照十五批　·　V 换机位　·　R 换分辨率';
  const bar=document.getElementById('editions')!;
  bar.ariaLabel='绘制方式';
  bar.innerHTML=`<div id="presets" role="group" aria-label="同帧对照"></div>
    <div id="effects" role="group" aria-label="在第十五批上叠加"></div>
    <select id="layer" aria-label="检查图层"><option>完整画面</option><option>基础色</option><option>物体分组</option><option>太阳阴影</option><option>局部灯光</option><option>分组与深度</option></select>`;
  bar.insertAdjacentHTML('beforebegin',`<a href="./compare.html">四图对照</a>
    <div id="angles" role="group" aria-label="构图起点，点击可还原角度"></div>
    <div id="resolution" role="group" aria-label="逻辑分辨率"></div>`);
  const layerPicker=document.querySelector<HTMLSelectElement>('#layer')!;
  layerPicker.onchange=()=>{layer.value=layerPicker.selectedIndex; draw();};
  const style=document.createElement('style');
  style.textContent=`
    main{padding-block:8px;container-type:inline-size}header{padding:0 0 8px;gap:7px}
    header .brand svg{width:44px}header h1{font-size:21px}header small{letter-spacing:.14em}
    header a{color:var(--jade);padding:7px}header [role=group]{display:flex;gap:4px}
    #resolution{gap:0}#resolution button{font:600 13px/1.5 Consolas,monospace;padding:7px 10px}
    #editions{width:100%;justify-content:space-between;margin:0;gap:4px}
    #editions button{font-size:14px;letter-spacing:0;padding:6px 13px;font-weight:500}
    #effects button[aria-pressed=true]{background:#183c3c;color:#a1efd7;border-color:#65a995}
    #switch{color:var(--gold);border-color:var(--gold);min-width:7.5em}#switch:hover{background:var(--gold);color:var(--ink)}
    #layer{color:var(--jade)}
    @container(max-width:940px){#editions button{font-size:13px;padding:7px 6px}#resolution button{padding-inline:5px}}
    @container(max-width:775px){#presets,#angles{width:100%}#resolution{order:1;width:100%}#editions{order:2}
      header [role=group] button{flex:1}#resolution button{padding-inline:0}#effects{flex:1}#presets{order:0}}
    @container(max-width:490px){#resolution button{font-size:12px;letter-spacing:-.04em}#editions button{padding:8px 2px;font-size:12px}
      #switch{min-width:5em}#layer{font-size:12px;width:86px;padding:7px 2px}#angles button{font-size:12px}
      #effects{min-width:100%;order:1}#presets{width:auto;flex:1;flex-wrap:wrap}#switch{flex-basis:100%}#layer{align-self:stretch}
      footer{text-align:center}header [role=group]{gap:3px}}
  `;
  document.head.append(style);
  function button(parent:string,id:string,label:string,title:string,click:()=>void){
    const b=document.createElement('button');
    b.id=id; b.textContent=label; b.title=title; b.onclick=click;
    document.getElementById(parent)!.append(b);
    return b;
  }
  function set(value:number) {
    mask.value=value;
    if(value>baseline) saved=value;
    reflect(); draw();
  }
  function project(value:boolean) {regular=value; reflect(); draw(true);}
  const route=button('angles','route','原机位','恢复路线相机角度，保留缩放',()=>project(false));
  const standard=button('angles','iso','Pixel B · 45° / 30°','方位 45°，仰角 30°，可继续拖动',()=>project(true));
  const presets=[['original','第十二批',twelve],['previous','第十五批',baseline],['group','仅组明暗',baseline|grouped],['all','十六全开',complete]] as const;
  const choices=presets.map(([id,label,bits])=>button('presets',id,label,label,()=>set(bits)));
  const toggle=button('presets','switch','对照十五批','C 同帧切换',()=>set(mask.value===baseline?saved:baseline));
  const effects=[['tone','成组明暗',grouped],['outline','组内轮廓',outline],['spacing','亮尖间距',spacing],['shadow','简化阴影',shadows]] as const;
  const switches=effects.map(([id,label,bit])=>button('effects',id,label,`叠加或关闭${label}`,()=>set((mask.value|baseline)^bit)));
  reflect=()=>{
    route.ariaPressed=String(!regular); standard.ariaPressed=String(regular);
    choices.forEach((b,i)=>b.ariaPressed=String(presets[i]![2]===mask.value));
    switches.forEach((b,i)=>b.ariaPressed=String(!!(mask.value&effects[i]![2])));
    toggle.textContent=mask.value===baseline?'返回组合':'对照十五批';
    layerPicker.selectedIndex=layer.value;
  };
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') toggle.click();
    if(e.code==='KeyV') project(!regular);
    if(/^Digit[0-3]$/.test(e.code)) choices[Number(e.code.slice(-1))]!.click();
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{if(!e.persisted) window.removeEventListener('keydown',shortcut);});
  reflect();
  return document.getElementById('resolution')!;
}
