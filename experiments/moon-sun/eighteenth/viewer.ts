import { comparePond } from '../eighth/compare';
import { prepare } from '../eleventh/prepare';
import { mask } from '../eleventh/study';
import { prepareSurfaces } from '../twelfth/surfaces';
import { prepareStrokes } from '../fourteenth/strokes';
import { prepareStructure } from '../fifteenth/structure';
import { groupSurfaces } from '../sixteenth/planting';
import { complete } from '../sixteenth/study';
import { prepareShapes } from '../seventeenth/shapes';
import { drawings, inspect, mode, subject } from '../seventeenth/study';
import { leafWash } from '../seventeenth/finish';
import { choices, example, finish, join, legacy, mapping, openPond, reorder, selected, target } from './layout';
import { woodlandMix } from './lighting';
import { models } from './models';
import { openRidge } from './ridge';
import { Mesh } from 'three';

const ridge=example==='ridge', external=ridge||example==='import';
const iso={yaw:Math.PI/4,elevation:Math.PI/6};
let standard=false;
const project=()=>standard?iso:undefined;
let sync:()=>void;
mask.value=complete;mode.value=2;leafWash.value=finish.wash;
woodlandMix.value=legacy?1:finish.wash;
function reset() {standard=false;inspect.value=0;subject.value=3;sync();}

function controls(draw:(home?:boolean)=>void) {
  document.title=`${choices[example]} · 第十八批树冠换件`;
  document.querySelector('header small')!.textContent='PIXEL WORLD　/　18';
  document.querySelector('h1')!.textContent=ridge?'风车山道':'森林池塘';
  document.getElementById('fixedSize')!.hidden=true;
  document.getElementById('keys')!.textContent=`C 同帧对照　·　M 剪影　·　V 换机位${ridge?'':'　·　R 换分辨率'}`;
  if(ridge) document.getElementById('keys')!.parentElement!.lastChild!.textContent='　·　拖动转镜　·　滚轮缩放';
  const editions=document.getElementById('editions')!;
  editions.ariaLabel='树冠画法';
  editions.insertAdjacentHTML('beforebegin',`<nav aria-label="选择换件样本">${Object.entries(choices).map(([key,name])=>
    `<a id="${key}" href="?case=${key}" ${example===key?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
    <a id="compare" href="./compare.html">审片对照</a>`);
  editions.innerHTML=`<div class="row" role="group" aria-label="画法"><button id="base">原网格</button><button id="brush">重画树冠</button></div>
    <div class="row" role="group" aria-label="图层"><button id="lit">受光</button><button id="mask">树冠剪影</button><button id="parts">部件</button></div>
    <div class="row" role="group" aria-label="机位"><button id="route">原机位</button><button id="iso">45° / 30°</button></div>
    <div id="resolution" class="row" role="group" aria-label="分辨率"></div>`;
  const scene=document.querySelector<HTMLCanvasElement>('#pool canvas')!;
  const [tree,second]=JSON.parse(scene.dataset.trees!);
  const info=document.createElement('div');info.id='summary';info.className='row';
  const tip=example==='pair'?'两棵共享一份模型':example==='control'?`路牌与叶片同色，路牌生成 ${second.dabs} 笔`:
    external?(tree.dabs?(join?`闭合 ${scene.dataset.joints} 处材质接缝`:'直接导入，开口可能误判为垂枝'):'未取到叶团，保留原网格'):
    example==='autumn'?(legacy?'原林地调色覆盖了秋色':'秋叶色阶与环境染色'):'从叶片三角面取形';
  info.innerHTML=`<span>${tip}</span><span>单树　${tree.solids} 个叶团　${tree.trails} 条垂枝　${tree.dabs} 笔</span>`;
  function toggle(id:string,key:string,value:string,active:boolean,disable:string,enable:string) {
    const a=document.createElement('a'),url=new URL(location.href);
    if(active) url.searchParams.delete(key);else url.searchParams.set(key,value);
    a.id=id;a.href=url.href;a.textContent=active?disable:enable;info.append(a);
  }
  if(example==='autumn') toggle('grade','grade','classic',legacy,'使用材质色阶','对照原林地调色');
  if(external) {
    const model=document.createElement('select');model.id='model';model.ariaLabel='外来树模型';
    for(const name of Object.keys(models)) model.add(new Option(`tree_${name}`,name));
    model.value=selected;model.onchange=()=>{
      const url=new URL(location.href);url.searchParams.set('model',model.value);url.searchParams.delete('slot');location.assign(url);
    };
    const slots=document.createElement('select');slots.id='map';slots.ariaLabel='指定树叶材质槽';
    slots.add(new Option('自动识别材质名','auto'));slots.add(new Option('关闭识别','off'));
    for(const name of Object.keys(JSON.parse(scene.dataset.slots!))) slots.add(new Option(`指定叶片 · ${name}`,name));
    slots.value=mapping===null?'auto':mapping||'off';
    slots.onchange=()=>{
      const url=new URL(location.href);url.searchParams.delete('slot');url.searchParams.delete('map');
      if(slots.value==='off') url.searchParams.set('map','off');
      else if(slots.value!=='auto') url.searchParams.set('slot',slots.value);
      location.assign(url);
    };
    info.append(model,slots);
    toggle('order','order','reverse',reorder,'原顶点顺序','反序重导');
    toggle('seams','seams','raw',!join,'自动闭合接缝','直接导入');
    toggle('season','season','autumn',finish.wash!==1,'换绿叶','换秋叶');
  }
  if(external||example==='control') info.insertAdjacentHTML('beforeend','<a href="https://kenney.nl/assets/nature-kit" target="_blank" rel="noopener">Kenney · CC0</a>');
  document.querySelector('footer')!.before(info);
  const style=document.createElement('style');
  style.textContent=`main{padding-block:7px;container-type:inline-size}header{gap:6px;padding-bottom:7px}
    header .brand svg{width:42px}header h1{font-size:20px}header small{letter-spacing:.12em}
    nav{gap:2px}nav a{padding:8px 9px;font-size:14px}#compare{font-size:14px;padding:6px}
    #editions{width:100%;justify-content:space-between;gap:5px;margin:1px 0}#editions .row{gap:2px}
    #editions button{padding:5px 10px;font-size:14px;font-weight:500;letter-spacing:0}
    #resolution,#resolution button{font:600 13px/1.6 Consolas,monospace;color:var(--mute)}
    #editions .row:not(:first-child) [aria-pressed=true]{background:#193839;border-color:#61ac9d;color:#a8f0dd}
    #summary{font-size:13px;color:var(--mute);gap:6px 20px;padding-bottom:6px}#summary a{color:var(--jade)}
    #map,#model{padding:2px 4px;color:var(--jade)}.play{padding:8px 0}footer{padding-top:6px;gap:4px}footer span:first-child{line-height:1.9}
    @container(max-width:1000px){nav a{padding:6px;font-size:13px}#editions button{padding:6px;font-size:13px}}
    @container(max-width:870px){nav{width:100%;order:2;display:grid;grid-template-columns:repeat(4,1fr);text-align:center}
      #editions{order:3}#resolution{width:100%;justify-content:center}#editions button{flex:1}nav a{padding:5px 1px}#summary{font-size:12px}}
    @container(max-width:550px){#editions .row:first-child{width:100%}#editions .row{flex:auto}#editions button{font-size:12px;padding:6px 3px}
      #resolution{flex-basis:100%}#compare{order:0}#summary{gap:3px 12px}footer{text-align:center}}`;
  document.head.append(style);
  const bind=(id:string,action:()=>void,home=false)=>{
    const b=document.getElementById(id)!;
    b.onclick=()=>{action();sync();draw(home);};
    return (pressed:boolean)=>b.ariaPressed=String(pressed);
  };
  const raw=bind('base',()=>subject.value=2),paint=bind('brush',()=>subject.value=3);
  const lit=bind('lit',()=>inspect.value=0),matte=bind('mask',()=>inspect.value=3),parts=bind('parts',()=>inspect.value=2);
  const route=bind('route',()=>standard=false,true),angle=bind('iso',()=>standard=true,true);
  sync=()=>{raw(subject.value===2);paint(subject.value===3);lit(!inspect.value);matte(inspect.value===3);parts(inspect.value===2);route(!standard);angle(standard);};
  function key(e:KeyboardEvent) {
    if(e.repeat||e.metaKey||e.altKey||e.ctrlKey||e.target instanceof HTMLSelectElement) return;
    const id=e.code==='KeyV'?(standard?'route':'iso'):e.code==='KeyC'?(subject.value===2?'brush':'base'):
      e.code==='KeyM'?(inspect.value===3?'lit':'mask'):null;
    if(id) document.getElementById(id)!.click();
  }
  window.addEventListener('keydown',key);
  window.addEventListener('pagehide',e=>{if(!e.persisted) window.removeEventListener('keydown',key);});
  sync();
  return document.getElementById('resolution')!;
}

if(ridge) openRidge(controls,reset,project);
else comparePond({initialIndex:2,initialWeather:'sun',controls,reset,create:openPond,
  get projection(){return project();},
  prepare(scene) {
    prepare(scene);
    prepareSurfaces(scene.world,scene.grove);
    prepareStrokes(scene);prepareStructure(scene);groupSurfaces(scene.world);
    prepareShapes(scene.world,scene.grove.fixtures,target.get(scene.world)!);
    const layer=drawings.get(scene.world.scene)!;
    const leaves=layer.children.find(mesh=>mesh instanceof Mesh && mesh.material.uniforms.leaves);
    scene.world.canvas.dataset.brushCount=String(leaves instanceof Mesh?leaves.geometry.instanceCount:0);
  },
});
