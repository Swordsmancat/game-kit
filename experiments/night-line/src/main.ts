import { capacity, line, start, step, supply, type Action } from './core/line';
import { axle, createScene, names } from './scene';

const drawings = {
 F:'<path d="M22 2C25 12 12 11 15 22L9 16C-3 36 22 46 32 33Q41 22 28 11L27 20Z" fill="currentColor"/><path fill="#fff2b2" d="M22 20L15 30Q14 38 21 38Q31 37 22 20"/>',
 L:'<circle cx="20" cy="20" r="11" fill="currentColor"/><circle cx="17" cy="17" r="4" fill="white"/><path d="M20 1V6 M20 34V39 M1 20H6 M34 20H39 M6 6L10 10 M30 30L34 34 M6 34L10 30 M30 10L34 6" stroke="currentColor" stroke-width="3"/>',
 E:'<path d="M4 16V24M12 10V30M20 3V37M28 10V30M36 16V24" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
 P:'<path d="M20 1L38 29L20 39L2 29Z" fill="currentColor"/><path d="M20 2V25L3 29Z" fill="#fff6c7"/><path d="M20 25L37 29L20 38Z" fill="#186c72"/>',
 sound:'<path fill="currentColor" d="M4 14H12L22 5V35L12 26H4Z"/><path d="M26 12Q34 20 26 28M31 7Q43 20 31 33" fill="none" stroke="currentColor" stroke-width="3"/>',
 muted:'<path fill="currentColor" d="M4 14H12L22 5V35L12 26H4Z"/><path d="M26 14L38 26M38 14L26 26" fill="none" stroke="currentColor" stroke-width="3"/>',
 reset:'<path stroke="currentColor" fill="none" stroke-width="3.8" d="M6 16A14 14 0 1 1 9 29M4 5V17H16"/>',
}
function icon(kind:keyof typeof drawings,size=24){
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">${drawings[kind]}</svg>`
}
const descriptions={ F:'固定产出 3 热', L:'固定产出 3 光', E:'沿用左侧颜色，产量 +1', P:'反转左侧颜色，产量 +1' }
const colors={ F:'#ffac68', L:'#89e8ff', E:'#c9afff', P:'#92e6c2' }
const app=document.getElementById('app')!
app.innerHTML=`<style>
#generator{position:absolute;right:18px;top:68px;height:42px;width:172px;border:1px solid #f6ca76;border-radius:9px;background:#18273c;color:#ffdc90;font-weight:bold;box-shadow:0 3px 0 #0b1629}#generator:hover,#generator.armed{background:#f6ca76;color:#122034}#generator:disabled{border-color:#61738c;color:#b7c3cf;background:#192942;box-shadow:none;font-weight:normal}.car.source{outline:2px solid #ffd178;outline-offset:-2px;background:#ffbf341a}.hint.offset{left:37%}.gauge .track i{transition-duration:.14s}
*{box-sizing:border-box}body{background:#081221;color:#fff1d2;font:16px 'Microsoft YaHei',sans-serif}main{width:800px;height:560px;position:absolute;top:50%;left:50%;transform-origin:center;background:#111e31;overflow:hidden;--gold:#f6ce85;--edge:#445569}canvas,#wagons{position:absolute;inset:0}button{outline-offset:2px;font:inherit;color:inherit;cursor:pointer;padding:0;border:0;background:none;touch-action:none}button:disabled{cursor:default}button:active:not(:disabled){transform:translateY(2px)}svg{display:block;flex:none}header,.stats,aside,footer,.row,.gauge,.offer,.route,.tool,.go,#controls{display:flex;align-items:center}header{position:absolute;inset:0 0 auto;height:60px;padding:0 18px 0 24px;gap:16px;border-bottom:1px solid #837353;background:linear-gradient(90deg,#101c2f,#122237)}h1,h2,p{margin:0}h1{font:900 28px SimSun,serif;letter-spacing:4px;color:#ffe2a8}.route{font-size:14px;gap:7px;color:#c5d4df}.stops{display:flex;align-items:center;gap:2px}.stops i{border:2px solid #778298;border-radius:50%;height:11px;width:11px;position:relative;margin-right:11px}.stops i:not(:last-child):after{content:'';position:absolute;left:11px;top:3px;width:9px;background:#778298;height:1px}.stops .on{background:#ffcc78;box-shadow:0 0 10px #ffc87b80;border-color:#ffdc89}.stops i:last-child{margin-right:2px}.route b{color:var(--gold)}.stats{font-size:15px;margin-left:auto;gap:9px}.stats strong{font-size:20px;color:#ffcb8f}.hull{display:flex;gap:3px;transform:skewX(-9deg)}.hull i{height:17px;width:9px;background:#32445a;border-radius:2px}.hull .ok{background:#f1bd70}.hull .risk{background:#d6604d;animation:warn 1s infinite alternate}@keyframes warn{to{opacity:.4}}#controls{gap:5px}.tool{width:39px;height:39px;justify-content:center;border-radius:50%;color:#d8e3ec}.tool:hover{background:#ffffff20}.car{position:absolute;height:158px;top:120px;width:109px;border-radius:14px}.car:hover,.car:focus-visible{background:#fff8cf1c}.car:active{cursor:grabbing}.hint{position:absolute;top:72px;left:50%;transform:translateX(-50%);padding:7px 17px;background:#0b1629dc;font-size:15px;border-radius:20px;color:#f5ead5;white-space:nowrap;letter-spacing:.5px}.panel{background:linear-gradient(#16283b,#0a1726);position:absolute;inset:308px 0 0;border-top:2px solid #bc9561;padding:0 22px;box-shadow:0 -6px 20px #08101d66}aside{height:75px;justify-content:space-between;border-bottom:1px solid #385165}.station{width:162px}.station p{font-size:13px;color:#b4c5d2;letter-spacing:2px}.station h2{font-size:23px;letter-spacing:2px;line-height:32px}.gauge{width:171px;gap:9px}.gauge .track{height:6px;background:#0a1422;margin-top:5px;width:121px;border-radius:3px;overflow:hidden}.track i{display:block;height:100%;background:currentColor;transition:width .25s}.gauge b{font-size:22px;font-family:Arial,sans-serif}.row{justify-content:space-between}.summary{width:165px;text-align:right}.summary b{font-size:20px}.summary p{color:#c2d2db;font-size:14px;margin-top:3px}.safe{color:#94efc7}.hurt{color:#ff9478}footer{height:42px;font-size:15px;color:#d1dde5;justify-content:space-between}footer b{color:var(--gold);font-weight:normal}#choices{display:grid;grid-template-columns:1fr 1fr 178px;gap:13px}.offer,.go{border-radius:9px;height:106px;position:relative}.offer{justify-content:flex-start;text-align:left;gap:12px;padding:14px 13px;background:linear-gradient(120deg,#22394f,#16273d);border:1.5px solid #5e7182;box-shadow:0 4px 0 #050e18}.offer:hover{border-color:var(--c);background:#273f54}.offer[aria-pressed=true]{border:2px solid var(--c);background:linear-gradient(112deg,color-mix(in srgb,var(--c) 16%,#152236),#1c3047)}.offer b{color:var(--c);font-size:21px;letter-spacing:1px}.offer p{margin-top:9px;white-space:nowrap;font-size:15px;color:#f0ebdf}.offer .seal{width:46px;height:56px;display:grid;place-items:center;background:#0b182886;border-radius:21px;color:var(--c);box-shadow:inset 0 0 0 1px #ffffff25}.offer em{position:absolute;top:10px;right:10px;color:var(--c);font:14px 'Microsoft YaHei'}.go{flex-direction:column;justify-content:center;background:linear-gradient(#ffdc91,#e79f4d);color:#38200e;box-shadow:0 4px #995025,inset 0 0 0 2px #ffdc9e;font-weight:900;font-size:25px;letter-spacing:4px}.go span{font-size:14px;font-weight:normal;letter-spacing:1px;margin-top:6px}.go:hover:not(:disabled){filter:brightness(1.09)}.go:disabled{background:#27384a;box-shadow:inset 0 0 0 1px #516276,0 4px #0a121c;color:#acbdca;font-size:19px;letter-spacing:1px}.ending{text-align:center;display:flex;flex-direction:column;align-items:center;gap:13px;padding-top:22px}.ending h2{font:bold 34px SimSun;color:#ffe5a9;letter-spacing:5px}.ending p{color:#cbdae3}.ending .go{width:230px;height:56px;font-size:21px;margin-top:6px}.ending .record{letter-spacing:1px;color:#f2cca0}button:focus-visible{outline:2px solid #fff}
</style><main><canvas width="1600" height="620" style="width:800px;height:310px"></canvas><div id="wagons"></div><header><h1>末班列车</h1><div class="route"></div><div class="stats"></div><div id="controls"><button class="tool" id="sound"></button><button class="tool" id="reset" title="重新出发" aria-label="重新出发">${icon('reset')}</button></div></header><div class="hint"></div><section class="panel" aria-live="polite"></section></main>`
const main=app.querySelector('main')!, panel=main.querySelector<HTMLElement>('.panel')!, hint=main.querySelector<HTMLElement>('.hint')!, wagons=main.querySelector<HTMLElement>('#wagons')!, sound=main.querySelector<HTMLButtonElement>('#sound')!
const scene=createScene(main.querySelector('canvas')!)
function resize(){main.style.transform=`translate(-50%,-50%) scale(${Math.min(innerWidth/800,innerHeight/560)})`}
resize();addEventListener('resize',resize)
let audio:AudioContext|undefined, quiet=false
function tone(hz:number,duration:number,volume:number,delay=0,type:OscillatorType='sine',bend=1){
  if(quiet || !window.AudioContext)return
  audio ??= new AudioContext()
  if(audio.state==='suspended')void audio.resume()
  const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime+delay
  osc.type=type;osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(hz*bend,now+duration)
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.018);gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  osc.connect(gain);gain.connect(audio.destination);osc.start(now);osc.stop(now+duration)
}
function showSound(){sound.innerHTML=icon(quiet?'muted':'sound');sound.title=quiet?'开启声音':'静音';sound.setAttribute('aria-label',sound.title)}
showSound();sound.onclick=()=>{quiet=!quiet;if(quiet)void audio?.suspend();else tone(665,.22,.08);showSound()}
let state=start(), selected=-1, moving=false, launch=0, fittedAt=-1000, road=0, dawnAt=-1, result='', played=-1
let stop=line[0]!, output=supply(state.cars,stop)
let press:{index:number;x:number;y:number}|undefined
let arming=false
const generator=document.createElement('button')
generator.id='generator'
main.append(generator)
generator.onclick=()=>{
  if(state.dynamo!==null) return dispatch({kind:'generate',target:null})
  arming=!arming;selected=-1;tone(arming?554:330,.24,.075);render()
}
function dispatch(a:Action){
  selected=-1;press=undefined;arming=false
  if(a.kind==='depart'){
    moving=true;launch=performance.now();played=-1
    tone(392,.58,.12,0,'triangle',1.06);tone(587,.62,.075,.05,'sine',1.03)
  }else{
    if(a.kind==='restart'){moving=false;result='';road=0;dawnAt=-1}
    state=step(state,a)
    if(a.kind==='fit')fittedAt=performance.now()
    if(a.kind==='generate'&&a.target!==null)tone(330,.45,.09,0,'triangle',2.5)
    else {tone(126,.13,.12,0,'triangle',.35);tone(a.kind==='swap'?523:392,.21,.08,.065)}
  }
  render()
}
main.querySelector<HTMLButtonElement>('#reset')!.onclick=()=>dispatch({kind:'restart'})
function render(){
  stop=line[Math.min(state.section,4)]!;output=supply(state.cars,stop,state.dynamo)
  const {hull,draft,section,cars,status}=state, {damage,cold,dark}=output
  const active=status==='station',ready=draft!==null, next=line[section+1]
  const generating=state.dynamo!==null, hot=output.chain.some((v,i)=>i>0&&!v.light)
  generator.hidden=!active||moving||!ready
  generator.disabled=state.spent||(!hot&&!generating)
  generator.classList.toggle('armed',arming||generating)
  generator.textContent=state.spent?'应急发电已用':generating?'撤销发电':arming?'取消选车':!hot?'发电需热车厢':'应急发电 × 1'
  hint.classList.toggle('offset',!generator.hidden)
  main.querySelector('.route')!.innerHTML=`午夜 <div class="stops">${line.map((_,i)=>`<i class="${section>=i?'on':''}"></i>`).join('')}</div><b>黎明</b>`
  main.querySelector('.stats')!.innerHTML=`车况 <div class="hull">${Array.from({length:capacity},(_,i)=>`<i class="${i>=hull?'':ready&&i>=hull-damage?'risk':'ok'}"></i>`).join('')}</div><strong>${hull}</strong>`
  wagons.innerHTML=active&&!moving?cars.map((car,i)=>`<button aria-label="第${i+1}节${names[car]}" data-index="${i}" class="car" style="left:${axle[i+1]!-54}px"></button>`).join(''):''
  if(!active){
    const won=status==='dawn'
    hint.textContent=won?'05:46　·　终点站':'风雪里，最后一盏灯熄灭了'
    panel.innerHTML=`<div class="ending"><h2>${won?'开进了黎明':'停在了'+stop.name}</h2><p>${won?'天亮了，整列车的人都在窗边。':`缺热 ${cold}、缺光 ${dark}${generating?'，应急发电另扣 1':''}，车况耗尽。`}</p><p class="record">驶过 ${section} / 5 段　·　剩余车况 ${hull} / ${capacity}</p><button class="go">再开一程</button></div>`
    panel.querySelector('button')!.onclick=()=>dispatch({kind:'restart'});return
  }
  hint.textContent=moving?`驶向${stop.name}　·　逐节供能中`:selected>=0?'再点另一节车厢互换位置':cars.length>1?'点两节车厢互换位置　·　从左往右供能':ready?'发车前可以改选　·　保住车况穿过五段长夜':'每站选一节车厢　·　保住车况穿过五段长夜'
  if(arming){
    hint.textContent='点高亮车厢，本段热转光　·　全程一次，扣 1 车况'
    wagons.querySelectorAll('.car').forEach((el,i)=>el.classList.toggle('source',!output.chain[i+1]!.light))
  }else if(generating&&!moving)hint.textContent=`第 ${state.dynamo!+1} 节本段热转光　·　改装或换位将撤销发电`
  const gauge=(c:'F'|'L',label:string,n:number,need:number)=>`<div class="gauge" style="color:${colors[c]}">${icon(c,33)}<div><div class="row">${label}<div><b>${n}</b> / ${need}</div></div><div class="track"><i style="width:${Math.min(100,100*n/need)}%"></i></div></div></div>`
  panel.innerHTML=`<aside><div class="station"><p>第 ${section+1} / 5 段</p><h2>${stop.name}</h2></div>${gauge('F','供热',output.heat,stop.heat)}${gauge('L','照明',output.light,stop.light)}<div class="summary"><b class="${damage?'hurt':'safe'}">${damage?(damage>=hull&&ready?'将停驶 ':'')+'车况 −'+damage:'全程无损'}</b><p>${damage?'每缺 1 点扣 1 车况':'本段供给充足'}</p></div></aside><footer><span><b>本站二选一</b>　${result||'点选车厢试装'}</span><span>${next?`下段需求　热 ${next.heat}　光 ${next.light}`:'终点在望　·　车况大于 0 即可抵达'}</span></footer><div id="choices">${stop.offer.map((car,i)=>{
    const chosen=draft!==null&&cars[draft]===car
    return `<button class="offer" data-slot="${i}" style="--c:${colors[car]}" aria-pressed="${chosen}" ${moving?'disabled':''}><div class="seal">${icon(car,36)}</div><div><b>${names[car]}</b><p>${descriptions[car]}</p></div>${chosen?'<em>已装</em>':''}</button>`
  }).join('')}<button class="go" ${moving||!ready?'disabled':''}>${moving?'行驶中':ready?'发车 ›':'请先选车'}<span>${moving?'驶向下一站':ready?'锁定本节车厢':'可反复试装'}</span></button></div>`
  panel.querySelectorAll<HTMLButtonElement>('.offer').forEach((el,slot)=>el.onclick=()=>dispatch({kind:'fit',slot}))
  const go=panel.querySelector<HTMLButtonElement>('.go')!
  go.onclick=()=>dispatch({kind:'depart'})
  if(arming){go.disabled=true;go.textContent='请选择热车厢'}
  if(generating)panel.querySelector('.summary p')!.textContent=`缺热 ${cold} · 缺光 ${dark} · 发电 1`
  if(!damage)panel.querySelector('.summary b')!.textContent='本段无损'
  if(moving)showProgress(0)
}
function showProgress(count:number){
  let heat=0,light=0
  for(let i=0;i<count;i++){
    const v=output.chain[i]!
    if(v.light)light+=v.units
    else heat+=v.units
  }
  panel.querySelectorAll('.gauge').forEach((el,i)=>{
    const n=i?light:heat
    el.querySelector('b')!.textContent=String(n)
    el.querySelector<HTMLElement>('.track i')!.style.width=Math.min(100,100*n/(i?stop.light:stop.heat))+'%'
  })
}
function choose(i:number){
  if(arming){
    if(!output.chain[i+1]!.light)dispatch({kind:'generate',target:i})
    else tone(130,.16,.08)
    return
  }
  if(selected>=0&&selected!==i)dispatch({kind:'swap',a:selected,b:i})
  else {selected=selected===i?-1:i;tone(330,.16,.07);render()}
}
wagons.onpointerdown=e=>{
  const index=Number((e.target as HTMLElement).dataset.index)
  if(!Number.isInteger(index)||(!arming&&state.cars.length<2))return
  press={index,x:e.clientX,y:e.clientY};wagons.setPointerCapture(e.pointerId)
}
wagons.onpointerup=e=>{
  if(!press)return
  const {index,x,y}=press;press=undefined
  if(arming||Math.hypot(e.clientX-x,e.clientY-y)<10)return choose(index)
  const dest=Number((document.elementFromPoint(e.clientX,e.clientY) as HTMLElement|null)?.dataset.index)
  if(Number.isInteger(dest)&&dest!==index)dispatch({kind:'swap',a:index,b:dest})
}
wagons.onpointercancel=()=>{press=undefined}
wagons.onclick=e=>{if(e.detail===0&&(arming||state.cars.length>1))choose(Number((e.target as HTMLElement).dataset.index))}
render()
function draw(now:number){
  let trigger=-1, hit=0, travel=0
  if(moving){
    const dt=now-launch,chainMs=210*output.chain.length,duration=chainMs+720
    trigger=(dt-90)/210
    const index=Math.floor(trigger)
    if(index!==played&&index>=0&&index<output.chain.length){
      showProgress(index+1)
      const v=output.chain[index]!;played=index;tone((v.light?392:262)*Math.pow(2,index/12),.35,.095,0,'triangle')
    }
    travel=420*(1-Math.cos(Math.PI*Math.min(dt/duration,1)))/2
    if(dt>=chainMs+150&&output.damage){
      if(played!==99){tone(146,.48,.17,0,'triangle',.27);played=99}
      hit=Math.max(0,1-(dt-chainMs-150)/350)
    }
    if(dt>=duration){
      road+=420;travel=0;trigger=-1;moving=false;state=step(state,{kind:'depart'})
      result=output.damage?`上段车况 −${output.damage}`:'上段无损通过'
      if(state.status==='dawn'){dawnAt=now;[392,494,587,784].forEach((n,i)=>tone(n,.85,.09,i*.14))}
      else if(state.status==='lost'){tone(185,.55,.12);tone(110,.85,.14,.25)}
      else tone(659,.45,.06)
      render()
    }
  }
  scene(now*.001,road+travel,dawnAt<0?0:Math.min(1,(now-dawnAt)/950),state.section,state.cars,output.chain,state.draft,selected,trigger,moving,Math.max(0,1-(now-fittedAt)/240)**2,hit,state.dynamo,state.status!=='station')
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
