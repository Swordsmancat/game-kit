import {comparePond} from '../eighth/compare';
import {mill} from '../nineteenth/mill';
import {config,modes,probes,type Mode} from './settings';

const mountain=new URLSearchParams(location.search).get('scene')==='mill';
const title=mountain?'风车山道':'森林池塘';
const at=(id:string)=>document.getElementById(id)!;
const style=document.createElement('style');
style.textContent=`
main{width:min(1440px,calc(100% - 32px),max(900px,calc((100dvh - 302px)*16/9)));padding-top:10px}
header{gap:7px;padding-bottom:9px}.brand svg{width:45px}h1{font-size:21px}.brand small{letter-spacing:.13em}
#places{display:flex;gap:14px;margin-right:auto;margin-left:12px}#places a{color:var(--jade);white-space:nowrap}
#editions{gap:4px}#editions button{padding:6px 11px;letter-spacing:0;font-size:14px}
#editions button[aria-pressed=true]{color:#112730}#editions #switch{border-color:#986f47;color:var(--gold)}
#inspection,#size,.probePan{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#inspection{margin:0 0 9px;gap:10px}
#size{gap:0;margin-left:auto;color:var(--mute)}#size button,select#stage{font-size:13px;padding:5px 8px}
#guide{font-size:13px;color:var(--mute)}#guide b{font-weight:500;color:var(--jade)}#guide em{color:var(--gold);font-style:normal}
#pan{width:94px;accent-color:var(--jade)}.probePan{font-size:13px;color:var(--mute)}#shift{min-width:46px;font:13px Consolas,monospace;color:var(--jade)}
#tools{flex-wrap:wrap}#pool canvas[hidden]{display:none!important}#home{padding:3px 7px;font-size:12px}
@media(max-width:1120px){#guide{order:4;width:100%}#editions button{padding:6px 8px}main{width:calc(100% - 24px)}}
@media(max-width:960px){#places{margin:0 0 0 auto}#editions{width:100%;margin:0}#editions button{flex:1}}
@media(max-width:670px){#editions{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}#editions button{font-size:13px;padding:6px 2px}#editions #switch{grid-column:span 2}#inspection{gap:5px}#size{order:2;margin-left:0}#size button{font-size:12px;padding:4px 7px}#guide{font-size:12px}#pan{width:60px}#places{font-size:13px;gap:8px}.brand svg{width:33px}h1{font-size:17px}.brand small{font-size:10px}select#stage{font-size:12px;padding:5px 3px}.probePan{font-size:12px;gap:2px}#shift{min-width:39px}}
#inspection{min-height:32px}#shift{width:64px}#places{flex-shrink:0}
@media(max-width:420px){#editions{grid-template-columns:repeat(3,1fr)}#editions #switch{grid-column:span 3}#inspection{column-gap:4px}#pan{width:48px}#shift{width:48px}#places{width:100%;justify-content:space-between}}
`;
document.head.append(style);
document.title=`第二十批 · ${title}像素归属`;
document.querySelector('header small')!.textContent='PIXEL WORLD　/　20';
document.querySelector('h1')!.textContent=title;
at('fixedSize').hidden=true;
at('keys').textContent='C 对照十九批　·　1–6 切画法';
if(mountain)at('keys').parentElement!.lastChild!.textContent='　·　拖动转镜　·　滚轮缩放';
at('editions').insertAdjacentHTML('beforebegin',`<div id="places"><a id="change" href="./index.html${mountain?'':'?scene=mill'}">${mountain?'森林池塘':'风车山道'}</a><a id="gallery" href="./compare.html${mountain?'?scene=mill':''}">同帧审片</a></div>`);
at('pool').insertAdjacentHTML('beforebegin',`<div id="inspection"><select id="stage" aria-label="查看几何诊断"></select><span id="guide"></span><label class="probePan">微移<input id="pan" type="range" min="-16" max="16" step="1" value="0" aria-label="相机微移，单位为八分之一格"><output id="shift" for="pan"></output></label><button id="home">归零</button><div id="size"></div></div>`);
const stage=at('stage') as HTMLSelectElement,pan=at('pan') as HTMLInputElement;
const layers=['最终画面','表面竞争','选面变化','轮廓走向','无光归属','密采样参考','跨帧匹配','实例编号'];
const guides=['<b>3 × 3 选面</b>　慢拖镜头看细线和孔隙，静止时跨帧版等同整段版',
  '<em>橙</em> 不同实例　<b>青</b> 同实例断面　紫 同面颜色差',
  '<b>青</b> 覆盖　<em>金</em> 结构　红 台阶　紫 历史，显示最后一次改选',
  '<b>青</b> 横向　<em>金</em> 纵向　粉 细线或开口　白 台阶修正',
  '颜色区分实例，明暗表示几何朝向。按 1–6 看同一处归属',
  '5 × 5 诊断，橙与青为几何竞争，紫为同面颜色差',
  '拖动镜头　<b>青</b> 双侧匹配　橙 未沿用　紫 历史改选',
  '一色对应一个实例。微移相机可直接追踪同一条交界线'];
probes.forEach((id,i)=>stage.add(new Option(layers[i]!,id)));
let other:Mode='stable';
function reflect(){
  for(const id of modes)at(id).ariaPressed=String(config.mode===id);
  stage.selectedIndex=config.probe;
  at('guide').innerHTML=guides[config.probe]!;
  at('switch').textContent=config.mode==='previous'?'返回对照':'对照十九批';
  pan.value=String(config.pan*8);at('shift').textContent=`${Number(config.pan.toFixed(3))} 格`;
}
function reset(){config.mode='stable';config.pan=0;config.drag=false;config.probe=0;other='stable';reflect();}
function controls(draw:()=>void){
  function choose(id:Mode){
    if(id==='previous' && config.mode!=='previous')other=config.mode;
    config.mode=id;
    if(config.probe!==4 && config.probe!==7)config.probe=0;
    reflect();draw();
  }
  const labels=['原版','十九批','纯覆盖','结构选面','整段台阶','跨帧稳定'];
  const hints=['框架原画法','第十九批综合版','按可见面积选完整表面','连接细线并保护开口','沿两侧表面跟踪走向并重排台阶','在当前可见候选中参考前帧的轮廓位置'];
  modes.forEach((id,i)=>{
    const b=document.createElement('button');b.id=id;b.textContent=labels[i]!;b.title=`${i+1}　${hints[i]}`;b.onclick=()=>choose(id);at('editions').append(b);
  });
  const flip=document.createElement('button');flip.id='switch';flip.onclick=()=>choose(config.mode==='previous'?other:'previous');at('editions').append(flip);
  stage.onchange=()=>{config.probe=stage.selectedIndex;if(config.probe!==0 && config.probe!==4 && config.probe!==7)config.mode='stable';reflect();draw();};
  const pool=at('pool');
  const start=()=>{config.drag=true;};
  const stop=()=>{if(!config.drag)return;config.drag=false;if(config.mode==='stable'||config.mode==='previous')draw();};
  pool.addEventListener('pointerdown',start);pool.addEventListener('lostpointercapture',stop);
  pan.oninput=()=>{start();config.pan=pan.valueAsNumber/8;reflect();draw();};
  pan.onchange=stop;
  at('home').onclick=()=>{config.pan=0;config.drag=false;reflect();draw();};
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement)return;
    if(e.code==='KeyC')flip.click();
    if(/^Digit[1-6]$/.test(e.code))choose(modes[Number(e.code.slice(-1))-1]!);
  });
  reflect();return at('size');
}
if(mountain)mill(controls,reset);
else comparePond({controls,reset,initialIndex:2,initialWeather:'sun',prepare({world}){
  world.canvas.ariaLabel='森林池塘 · 实时像素归属';
}});
