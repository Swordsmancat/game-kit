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
@media(max-width:670px){#editions{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}#editions button{font-size:13px;padding:6px 2px}#editions #switch{grid-column:span 1}#inspection{gap:5px}#size{order:2;margin-left:0}#size button{font-size:12px;padding:4px 7px}#guide{font-size:12px}#pan{width:60px}#places{font-size:13px;gap:8px}.brand svg{width:33px}h1{font-size:17px}.brand small{font-size:10px}select#stage{font-size:12px;padding:5px 3px}.probePan{font-size:12px;gap:2px}#shift{min-width:39px}}
#inspection{min-height:32px}#shift{width:64px}#places{flex-shrink:0}
@media(max-width:420px){#editions{grid-template-columns:repeat(3,1fr)}#editions #switch{grid-column:span 1}#inspection{column-gap:4px}#pan{width:48px}#shift{width:48px}#places{width:100%;justify-content:space-between}}
`;
document.head.append(style);
document.title=`第二十一批 · ${title}色块分组`;
document.querySelector('header small')!.textContent='PIXEL WORLD　/　21';
document.querySelector('h1')!.textContent=title;
at('fixedSize').hidden=true;
at('keys').textContent='C 对照二十批　·　1–5 切画法';
if(mountain)at('keys').parentElement!.lastChild!.textContent='　·　拖动转镜　·　滚轮缩放';
at('editions').insertAdjacentHTML('beforebegin',`<div id="places"><a id="change" href="./index.html${mountain?'':'?scene=mill'}">${mountain?'森林池塘':'风车山道'}</a><a id="gallery" href="./compare.html${mountain?'?scene=mill':''}">同帧审片</a></div>`);
at('pool').insertAdjacentHTML('beforebegin',`<div id="inspection"><select id="stage" aria-label="查看分组诊断"></select><span id="guide"></span><label class="probePan">微移<input id="pan" type="range" min="-16" max="16" step="1" value="0" aria-label="相机微移，单位为八分之一格"><output id="shift" for="pan"></output></label><button id="home">归零</button><div id="size"></div></div>`);
const stage=at('stage') as HTMLSelectElement,pan=at('pan') as HTMLInputElement;
const layers=['最终画面','无光底色','连续合光','轮廓强度','表面连通','分组伪色','改动位置','跨帧匹配','色阶编号'];
const guides=['<b>同面分组</b>　拖动转镜，松手后跨帧版与规整版一致',
  '材质原色，尚未受光', '合并各光源，未加色阶、轮廓和雾效', '亮度表示轮廓强度，分组不会重画描边',
  '红 向右连通　绿 向下连通　蓝 可处理　黑 排除，通道叠加',
  '伪色区分实例和色阶，同色区域可能不相连',
  '<b>青</b> 分组　<em>金</em> 边界规整　紫 跨帧改选，灰色无改动',
  '拖动镜头　<b>青</b> 同面匹配　<em>橙</em> 拒绝　紫 历史改选',
  '按 2–5 切换画法，颜色表示描边前的明暗和色相编号'];
probes.forEach((id,i)=>stage.add(new Option(layers[i]!,id)));
let other:Mode='stable';
function reflect(){
  for(const id of modes)at(id).ariaPressed=String(config.mode===id);
  stage.selectedIndex=config.probe;
  at('guide').innerHTML=guides[config.probe]!;
  at('switch').textContent=config.mode==='previous'?'返回对照':'对照二十批';
  pan.value=String(config.pan*8);at('shift').textContent=`${Number(config.pan.toFixed(3))} 格`;
}
function reset(){config.mode='stable';config.pan=0;config.drag=false;config.probe=0;other='stable';reflect();}
function controls(draw:()=>void){
  function choose(id:Mode){
    if(id==='previous' && config.mode!=='previous')other=config.mode;
    config.mode=id;
    if(config.probe!==8 || id==='stock')config.probe=0;
    reflect();draw();
  }
  const labels=['原版','二十批','面内分组','边界规整','跨帧跟踪'];
  const hints=['框架原画法','二十批跨帧选面','沿同一表面的连通路径选择色阶','整理色块边界与面积','回投同一块表面的色阶，限当前候选'];
  modes.forEach((id,i)=>{
    const b=document.createElement('button');b.id=id;b.textContent=labels[i]!;b.title=`${i+1}　${hints[i]}`;b.onclick=()=>choose(id);at('editions').append(b);
  });
  const flip=document.createElement('button');flip.id='switch';flip.onclick=()=>choose(config.mode==='previous'?other:'previous');at('editions').append(flip);
  stage.onchange=()=>{config.probe=stage.selectedIndex;if(config.probe && (config.probe!==8 || config.mode==='stock'))config.mode='stable';reflect();draw();};
  const pool=at('pool');
  const start=()=>{config.drag=true;};
  const stop=()=>{if(!config.drag)return;config.drag=false;draw();};
  pool.addEventListener('pointerdown',start);pool.addEventListener('lostpointercapture',stop);
  pan.oninput=()=>{start();config.pan=pan.valueAsNumber/8;reflect();draw();};
  pan.onchange=stop;
  at('home').onclick=()=>{config.pan=0;config.drag=false;reflect();draw();};
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement)return;
    if(e.code==='KeyC')flip.click();
    if(/^Digit[1-5]$/.test(e.code))choose(modes[Number(e.code.slice(-1))-1]!);
  });
  reflect();return at('size');
}
if(mountain)mill(controls,reset);
else comparePond({controls,reset,initialIndex:2,initialWeather:'sun',prepare({world}){
  world.canvas.ariaLabel='森林池塘 · 实时色块分组';
}});
