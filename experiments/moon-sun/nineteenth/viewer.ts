import { comparePond } from '../eighth/compare';
import { mill } from './mill';
import { modes, settings, stages, features, type Mode } from './settings';

const mountain=new URLSearchParams(location.search).get('scene')==='mill';
const title=mountain?'风车山道':'森林池塘';
const at=(id:string)=>document.getElementById(id)!;
const modeLabels=['原版','合光分档','邻格选档','综合版'];
const stageNames=['最终画面','材质底色','场景深度','表面法线','边线强度','分档表面','连续受光','原版分档表面','深度边与折角'];
const items=[['filter','定向保边','沿亮度边界寻找色差最小的邻域'],['groups','联合选档','让同一表面相邻格共同选择明暗'],
  ['chroma','感知色阶','将 OKLab 的色度也分档'],['contours','连续轮廓','沿深度边的切线方向判断线段是否延续'],
  ['temporal','转镜稳定','暂停拖动时，仅参考仍可见表面的上一帧明暗档']] as const;
const style=document.createElement('style');
style.textContent=`
main{padding-top:9px;width:min(calc(100% - 32px),max(900px,calc((100dvh - 293px)*16/9)),1440px)}
header{gap:6px;padding-bottom:8px}.brand svg{width:42px}h1{font-size:21px}.brand small{font-size:11px}
#editions{gap:4px}#editions button{font-size:14px;letter-spacing:0;padding:6px 11px}#editions #switch{color:var(--gold);border-color:#987e55}
#inspect,.subrow,#switches,#size{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.subrow{margin:0 0 9px;gap:7px}
#switches button,#size button{font:13px/1.55 'Microsoft YaHei',sans-serif;padding:5px 8px}#switches button[aria-pressed=true]{color:var(--jade);background:#143539;border-color:#3a756d}
#size{margin-left:auto;font:13px Consolas,monospace;color:var(--mute);gap:0}#size button{letter-spacing:-.02em;padding-inline:7px}
#inspect select{font-size:13px;min-height:33px}#inspect{margin-right:7px}#tools{flex-wrap:wrap}#pool{isolation:isolate}#pool canvas[hidden]{display:none!important}
#gallery{font-size:14px}#places{display:flex;gap:13px;align-items:center;margin-left:auto;margin-right:9px}#places a{color:var(--jade);white-space:nowrap}
#editions button[aria-pressed=true],#editions button[aria-pressed=true] b{color:#112730}#editions button b{font:600 12px Consolas,monospace}#switches button:hover{border-color:var(--jade)}
@media(max-width:1030px){#size{order:2;margin-left:auto}main{width:calc(100% - 24px)}#switches{flex-wrap:wrap}.subrow{gap:5px}}
@media(max-width:850px){#editions{order:3;width:100%;margin:0}#editions button,#switches button{flex:1}#switches{order:4;width:100%}}
@media(max-width:600px){#inspect,#inspect select{margin:0;font-size:12px;flex:1;min-width:0}#size button{padding:6px 3px;font-size:12px}#places{gap:8px;margin-right:0}#gallery,#places a{font-size:12px}
#editions button,#switches button{padding:7px 2px;font-size:12px}#editions,#switches{gap:3px}.brand svg{width:32px}.brand{gap:4px}.brand small{font-size:9px;letter-spacing:.03em}h1{font-size:17px}#size{font-size:12px}}
@media(max-width:385px){#size button{font-size:11px;padding:7px 2px;word-spacing:-.2em}#editions button{font-size:11px}#switches button{padding-inline:1px}#editions button b{display:none}}
`;
document.head.append(style);
document.title=`第十九批 · ${title}整景着色`;
document.querySelector('header small')!.textContent='PIXEL WORLD　/　19';
document.querySelector('h1')!.textContent=title;
at('fixedSize').hidden=true;
at('keys').textContent='C 同帧切换　·　1–4 切画法';
if(mountain) at('keys').parentElement!.lastChild!.textContent='　·　拖动转镜　·　滚轮缩放';
at('editions').insertAdjacentHTML('beforebegin',`<div id="places"><a id="change" href="./index.html${mountain?'':'?scene=mill'}">${mountain?'森林池塘':'风车山道'}</a><a id="gallery" href="./compare.html">同帧审片</a></div>`);
at('pool').insertAdjacentHTML('beforebegin',`<div class="subrow"><label id="inspect"><select id="stage" aria-label="查看渲染阶段"></select></label><div id="switches" role="group" aria-label="综合版选项"></div><div id="size" role="group" aria-label="逻辑分辨率"></div></div>`);
const stage=at('stage') as HTMLSelectElement;
stages.forEach((id,i)=>stage.add(new Option(stageNames[i]!,id)));
let previous:Mode='full';
const modeId=(mode:Mode)=>mode==='full'?'combined':mode;
function reflect() {
  for(const mode of modes) at(modeId(mode)).ariaPressed=String(settings.mode===mode);
  for(const [id] of items) at(id).ariaPressed=String(settings.mode==='full'?settings[id]:id==='groups' && settings.mode==='joint');
  at('switch').textContent=settings.mode==='stock'?'返回组合':'对照原版';
  stage.selectedIndex=settings.stage;
}
function reset() {Object.assign(settings,features,{mode:'full',stage:0});previous='full';reflect();}
function controls(draw:()=>void) {
  function button(row:string,id:string,text:string,title:string,act:()=>void) {
    const b=document.createElement('button');b.id=id;b.title=title;b.innerHTML=text;
    b.onclick=()=>{act();reflect();draw();};at(row).append(b);
  }
  function choose(mode:Mode) {
    if(mode!=='stock') previous=mode;
    settings.mode=mode;settings.stage=0;
  }
  modes.forEach((id,i)=>button('editions',modeId(id),`<b>${i+1}　</b>${modeLabels[i]}`,['原始分光源量化','合成光照后按感知亮度分档','让相邻格参与选档','打开全部处理'][i]!,()=>{
    if(id==='full') Object.assign(settings,features);
    choose(id);
  }));
  button('editions','switch','','与原版同帧切换',()=>choose(settings.mode==='stock'?previous:'stock'));
  for(const [id,label,hint] of items) button('switches',id,label,hint,()=>{
    if(settings.mode!=='full') {
      const grouped=settings.mode==='joint';
      for(const [key] of items) settings[key]=grouped&&key==='groups';
    }
    settings[id]=!settings[id];choose('full');
  });
  stage.onchange=()=>{
    if(stage.selectedIndex!==0) choose('full');
    settings.stage=stages.indexOf(stage.value as typeof stages[number]);
    reflect();draw();
  };
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement) return;
    if(e.code==='KeyC') at('switch').click();
    if(/^Digit[1-4]$/.test(e.code)) at(modeId(modes[Number(e.code.slice(-1))-1]!)).click();
  });
  // A settled camera must not depend on how it arrived at its current angle.
  const pool=at('pool');
  pool.addEventListener('pointerdown',()=>settings.drag=true);
  pool.addEventListener('lostpointercapture',()=>{
    settings.drag=false;
    if(settings.mode==='full' && settings.temporal && !settings.stage) draw();
  });
  reflect();return at('size');
}
if(mountain) mill(controls,reset);
else comparePond({controls,reset,initialIndex:2,initialWeather:'sun',prepare({world}) {
  world.canvas.ariaLabel='森林池塘 · 实时像素着色';
}});
