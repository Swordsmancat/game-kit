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
document.title=`第二十三批 · ${title}轮廓与明暗`;
document.querySelector('header small')!.textContent='PIXEL WORLD　/　23';
document.querySelector('h1')!.textContent=title;
at('fixedSize').hidden=true;
at('keys').textContent='C 对照二十二批　·　1–5 切画法';
if(mountain)at('keys').parentElement!.lastChild!.textContent='　·　拖动转镜　·　滚轮缩放';
at('editions').insertAdjacentHTML('beforebegin',`<div id="places"><a id="change" href="./index.html${mountain?'':'?scene=mill'}">${mountain?'森林池塘':'风车山道'}</a><a id="gallery" href="./compare.html${mountain?'?scene=mill':''}">同帧审片</a></div>`);
at('pool').insertAdjacentHTML('beforebegin',`<div id="inspection"><select id="stage" aria-label="查看追踪及明暗诊断"></select><span id="guide"></span><label class="probePan">微移<input id="pan" type="range" min="-16" max="16" step="1" value="0" aria-label="相机微移，单位为八分之一格"><output id="shift" for="pan"></output></label><button id="home">归零</button><div id="size"></div></div>`);
const stage=at('stage') as HTMLSelectElement,pan=at('pan') as HTMLInputElement;
const layers=['最终画面','相邻表面','轮廓长度','跨帧追踪','描边调整','明暗调整','关闭轮廓追踪'];
const guides=['<b>轮廓与明暗</b>　C 对照上批，拖动转镜看轮廓',
  '红 向右　绿 向下　蓝 强发光，沿用上批分类',
  '<b>青</b> 连续长边　<em>金</em> 短边　紫 细线与保护边',
  '拖动观察　<b>青</b> 连续匹配　<em>金</em> 初次匹配　紫 未匹配　灰 无历史',
  '<b>青</b> 描边减弱　<em>金</em> 描边增强，按线条权重显示',
  '<em>金</em> 转亮　紫 转暗，显示主光可见性调整',
  '关闭本批轮廓历史，保留相同的轮廓重建与明暗简化'];
probes.forEach((id,i)=>stage.add(new Option(layers[i]!,id)));
let other:Mode='final';
function reflect(){
  for(const id of modes)at(id).ariaPressed=String(config.mode===id);
  stage.selectedIndex=config.probe;
  at('guide').innerHTML=guides[config.probe]!;
  at('switch').textContent=config.mode==='previous'?'返回对照':'对照二十二批';
  pan.value=String(config.pan*8);at('shift').textContent=`${Number(config.pan.toFixed(3))} 格`;
}
function reset(){config.mode='final';config.pan=0;config.drag=false;config.probe=0;other='final';reflect();}
function controls(draw:()=>void){
  function choose(id:Mode){
    if(id==='previous' && config.mode!=='previous')other=config.mode;
    config.mode=id;
    config.probe=0;
    reflect();draw();
  }
  const labels=['原版','二十二批','轮廓重建','明暗形状','综合版'];
  const hints=['框架原画法','上批主光分区与接缝','轮廓重建与运动追踪','独立整理明暗形状','轮廓与明暗同时启用'];
  modes.forEach((id,i)=>{
    const b=document.createElement('button');b.id=id;b.textContent=labels[i]!;b.title=`${i+1}　${hints[i]}`;b.onclick=()=>choose(id);at('editions').append(b);
  });
  const flip=document.createElement('button');flip.id='switch';flip.onclick=()=>choose(config.mode==='previous'?other:'previous');at('editions').append(flip);
  stage.onchange=()=>{config.probe=stage.selectedIndex;config.mode='final';reflect();draw();};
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
  world.canvas.ariaLabel='森林池塘 · 实时轮廓与明暗';
}});
