import { encounter, step, exhibition, ground, bossX, heroDuration, beastDuration } from './src/core/battle.ts'
import { layer, glow, receiveLight, quay } from './quay.mjs'
import { drawHero } from './hero.mjs'
import { drawTitan } from './titan.mjs'
import { impacts } from './impacts.mjs'
import { hud, button } from './hud.mjs'

const canvas=document.querySelector('canvas'), p=canvas.getContext('2d',{alpha:false})
p.imageSmoothingEnabled=false
const actors=layer(), hero=layer()
const mode={auto:true, paused:false, depth:true, fx:true, light:true}
const held=new Map(), pressed=new Set()
const commands={KeyJ:'strike',KeyK:'dodge',KeyL:'swap'}
const toggles={KeyF:'fx',KeyG:'depth',KeyH:'light'}
let battle, effects, stage, command, pending=0, last=0, dirty=true, backward=false
function reset(auto){
  battle=encounter();effects=impacts();mode.auto=auto;mode.paused=false;pending=0;command=undefined
  held.clear();pressed.clear();dirty=true
}
function advance(){
  const s=battle, previous=s.tick, startX=s.x
  const input=mode.auto?exhibition(s):{move:Number(pressed.has('KeyD'))-Number(pressed.has('KeyA')),command}
  step(s,input);command=undefined
  if(s.tick!==previous){ effects.next(s); backward=s.hero==='run' && s.x<startX }
  if(mode.auto && s.result && s.tick-s.at>155)reset(true)
  dirty=true
}
function paint(){
  const s=battle,time=s.tick/60
  stage.draw(p,s,mode.depth,mode.light,time)
  if(mode.fx)effects.draw(p,'back',mode.light)
  actors.clearRect(0,0,640,360);hero.clearRect(0,0,640,360)
  const beast=drawTitan(actors,{x:bossX,y:ground,time,action:s.boss,t:s.phase/beastDuration(s),broken:!s.armor})
  drawHero(hero,{x:s.x,y:ground,time,action:s.hero,t:s.age/heroDuration(s),weapon:s.weapon,backward})
  if(mode.light){
    receiveLight(actors,bossX,time);receiveLight(hero,s.x,time)
  }
  p.drawImage(actors.canvas,0,0)
  if(mode.light && !s.armor && s.boss!=='dead')glow(p,...beast.core,54,44,'#ff591b',.35+.07*Math.cos(time*6))
  p.drawImage(hero.canvas,0,0)
  if(mode.fx)effects.draw(p,'front',mode.light)
  stage.front(p,s,mode.depth)
  hud(p,s,mode,pressed)
  const label=[mode.auto?'演示':'挑战',s.hero,s.weapon,s.boss,s.armor,s.heart,s.hp,s.result??'进行中',s.signal??''].join(' ')
  if(canvas.dataset.status!==label)canvas.dataset.status=label
  if(mode.paused)canvas.dataset.frame=String(s.tick)
  dirty=false
}
function loop(now){
  if(!mode.paused && last) {
    pending+=Math.min(100,now-last)*.06
    while(pending>=1){pending--;advance()}
  }
  last=now
  if(dirty)paint()
  requestAnimationFrame(loop)
}
function press(id,code){
  if(!code || held.has(id))return
  if(code==='Enter'||code==='KeyR')reset(code==='Enter')
  else if(code==='Space'){mode.paused=!mode.paused;last=0}
  else if(code==='Period'){mode.paused=true;advance()}
  else if(toggles[code])mode[toggles[code]]=!mode[toggles[code]]
  else {
    if(mode.auto)reset(false)
    if(commands[code] && !mode.paused)command=commands[code]
  }
  held.set(id,code);pressed.add(code);dirty=true
}
function release(id){
  const code=held.get(id);held.delete(id)
  if(![...held.values()].includes(code))pressed.delete(code)
  dirty=true
}
async function start(){
  await Promise.all([quay().then(q=>{stage=q}),document.fonts.load('12px bell')])
  reset(true)
  function size(){
    const height=innerWidth<640 && innerHeight>innerWidth?664:424
    if(canvas.height!==height){canvas.height=height;p.imageSmoothingEnabled=false;dirty=true}
    canvas.style.width=`${Math.min(innerWidth,innerHeight*640/height,1280)}px`
  }
  size();window.addEventListener('resize',size)
  const codes=new Set(['KeyA','KeyD','KeyR','Enter','Space','Period',...Object.keys(commands),...Object.keys(toggles)])
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||!codes.has(e.code))return
    e.preventDefault();if(!e.repeat)press(e.code,e.code)
  })
  window.addEventListener('keyup',e=>release(e.code))
  canvas.addEventListener('pointerdown',e=>{
    const r=canvas.getBoundingClientRect()
    const code=button((e.clientX-r.left)*640/r.width,(e.clientY-r.top)*canvas.height/r.height,canvas.height>424)
    if(!code)return
    canvas.setPointerCapture(e.pointerId);press(e.pointerId,code)
  })
  canvas.addEventListener('lostpointercapture',e=>release(e.pointerId))
  window.addEventListener('blur',()=>{
    held.clear();pressed.clear();command=undefined;battle.queued=undefined
    if(!mode.auto)mode.paused=true
    last=0;dirty=true
  })
  requestAnimationFrame(loop)
}
start()
