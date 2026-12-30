import { comparePond } from '../eighth/compare';
import { prepare } from '../eleventh/prepare';
import { mask } from '../eleventh/study';
import { prepareSurfaces } from '../twelfth/surfaces';
import { prepareStrokes } from '../fourteenth/strokes';
import { prepareStructure } from '../fifteenth/structure';
import { groupSurfaces } from '../sixteenth/planting';
import { complete } from '../sixteenth/study';
import { prepareShapes } from './shapes';
import { willow } from './willow';
import { inspect, mode, subject } from './study';

const iso={yaw:Math.PI/4,elevation:Math.PI/6};
const twelve=511;
let standard=false,saved=2;
mask.value=complete;
let reflect:()=>void;
comparePond({initialIndex:2,initialWeather:'sun',controls,
  get projection(){ return standard?iso:undefined; },
  reset() {
    standard=false; mask.value=complete;
    mode.value=saved=2; inspect.value=0; subject.value=3;
    reflect();
  },
  prepare(scene) {
    prepare(scene);
    prepareSurfaces(scene.world,scene.grove);
    prepareStrokes(scene);
    prepareStructure(scene);
    groupSurfaces(scene.world);
    prepareShapes(scene.world,scene.grove.fixtures,(g,source,labels)=>willow(scene,g,source,labels));
  },
});

function controls(draw:(restoreAngles?:boolean)=>void) {
  document.title='森林池塘 · 第十七批柳冠与灯罩';
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　17';
  document.querySelector('h1')!.textContent='森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.textContent='1 / 2 / 3 切换三版　·　0 十二批　·　C 对照 A　·　V 换机位　·　R 换分辨率';
  const bar=document.getElementById('editions')!;
  bar.ariaLabel='像素造型';
  bar.insertAdjacentHTML('beforebegin',`<a id="compare" href="./compare.html">三版同帧对照</a>
    <div id="angles" role="group" aria-label="起始机位"></div>
    <div id="resolution" role="group" aria-label="逻辑分辨率"></div>`);
  bar.innerHTML=`<div id="presets" role="group" aria-label="同帧版本"></div>
    <div id="subjects" role="group" aria-label="应用新画法的对象"></div>
    <div id="layers" role="group" aria-label="查看图层"></div>`;
  const style=document.createElement('style');
  style.textContent=`
    main{padding-block:8px;container-type:inline-size}header{padding:0 0 8px;gap:7px}
    header .brand svg{width:44px}header h1{font-size:21px}header small{letter-spacing:.14em}
    header a{color:var(--jade);padding:7px}header [role=group]{display:flex;gap:4px}
    #resolution{gap:0}#resolution button{font:600 13px/1.5 Consolas,monospace;padding:7px 10px}
    #editions{width:100%;justify-content:space-between;margin:0;gap:4px}
    #editions button{font-size:14px;letter-spacing:0;padding:6px 12px;font-weight:500}
    #subjects button[aria-pressed=true],#layers button[aria-pressed=true]{background:#183c3c;color:#a1efd7;border-color:#65a995}
    @container(max-width:1020px){#editions button{font-size:13px;padding:7px 6px}#resolution button{padding-inline:5px}}
    @container(max-width:850px){#presets,#angles,#resolution{width:100%}header [role=group] button{flex:1}
      #subjects,#layers{flex:1}#resolution button{padding-inline:0}#editions button{padding-block:6px}}
    @container(max-width:490px){#resolution button{font-size:12px;letter-spacing:-.04em}#angles button{font-size:12px}
      #subjects,#layers{min-width:100%}#editions button{padding:7px 2px;font-size:12px}
      #presets{display:grid;grid-template-columns:1fr 1fr}footer{text-align:center}header [role=group]{gap:3px}}
  `;
  document.head.append(style);
  type Item=readonly [id:string,label:string];
  function group(parent:string,items:Item[],select:(index:number)=>void) {
    const box=document.getElementById(parent)!;
    const buttons=items.map(([id,label],i)=>{
      const b=document.createElement('button');
      b.id=id; b.textContent=label; b.onclick=()=>select(i); box.append(b);
      return b;
    });
    return (current:number)=>buttons.forEach((b,i)=>b.ariaPressed=String(i===current));
  }
  function choose(i:number) {
    mask.value=i===0?twelve:complete;
    mode.value=Math.max(0,i-1);
    if(mode.value) saved=mode.value;
    reflect(); draw();
  }
  function project(i:number) { standard=!!i; reflect(); draw(true); }
  const angle=group('angles',[['route','原机位'],['iso','Pixel B · 45° / 30°']],project);
  const preset=group('presets',[['original','第十二批'],['a','A · 第十六批'],['b','B · 限原轮廓'],['c','C · 重画外形']],choose);
  const scope=group('subjects',[['willow','仅柳冠'],['lamp','仅灯罩'],['both','两者']],i=>{
    subject.value=i+1;
    choose(1+(mode.value||saved));
  });
  const layer=group('layers',[['lit','完整画面'],['silhouette','单色剪影'],['parts','部件分区']],i=>{
    inspect.value=i; reflect(); draw();
  });
  reflect=()=>{
    angle(+standard); preset(mask.value===twelve?0:mode.value+1);
    scope(mode.value?subject.value-1:-1); layer(inspect.value);
  };
  function shortcut(e:KeyboardEvent) {
    if(e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') choose(mode.value?1:saved+1);
    if(e.code==='KeyV') project(+!standard);
    if(/^Digit[0-3]$/.test(e.code)) choose(Number(e.code.slice(-1)));
  }
  window.addEventListener('keydown',shortcut);
  window.addEventListener('pagehide',e=>{if(!e.persisted) window.removeEventListener('keydown',shortcut);});
  reflect();
  return document.getElementById('resolution')!;
}
