import { createGameHost } from '@game-kit/core'
import { createPixelStagePlugin, PIXEL_STAGE_SERVICE } from '@game-kit/plugin-pixel-stage'
import { createPixelfxPlugin, PIXELFX_SERVICE } from '@game-kit/plugin-pixelfx'
import { encounter, step, exhibition, hammers } from '../tide-bell/src/core/battle.ts'
import { drills, drillInput, commandLabel, signalLabel } from './drills.mjs'
import { passage } from './passage.mjs'
import { button } from '../tide-bell/hud.mjs'
import { layers, mountScene } from './scene.mjs'
import { contact } from './contacts.mjs'

const root=document.querySelector('main')
const compact=matchMedia('(max-width:639px) and (orientation:portrait)')
const actions={KeyJ:'strike',KeyK:'dodge',KeyL:'swap'}
const switches={KeyF:'fx',KeyG:'depth',KeyH:'light'}
const keys=new Set(['Space','Period','KeyN','KeyR','Enter','KeyA','KeyD','KeyM','KeyT','KeyY',...Object.keys(actions),...Object.keys(switches)])
const timings=Object.keys(hammers)
const mode={scene:'kiln',auto:true,paused:false,fx:true,light:true,depth:true,drill:null,history:[]}
let state=encounter(), host, changing=false

async function setup(ctx) {
  const service=ctx.require(PIXEL_STAGE_SERVICE), fx=ctx.require(PIXELFX_SERVICE)
  const {stage}=service, {canvas}=stage
  const held=new Map(), pressed=new Set()
  let scene, command, anchors, contactPoint, pending=0, backward=false, dirty=true
  function reset(auto,drill=null,hammer=state.hammer) {
    state=encounter(hammer);mode.auto=auto;mode.paused=false
    mode.drill=drill;mode.history.length=0
    pending=0;command=anchors=contactPoint=undefined;backward=false
    fx.clear();held.clear();pressed.clear();dirty=true
  }
  function remember(label){
    if(mode.history.length===6)mode.history.shift()
    mode.history.push(label)
  }
  function observe(event,command){remember(commandLabel(state.frame,event,command))}
  function review(drill,frame,hammer){
    reset(true,drill,hammer)
    for(let i=0;i<frame;i++)advance()
    mode.paused=frame>0
  }
  function advance() {
    if(mode.drill&&state.frame>=200){
      const paused=mode.paused
      reset(true,mode.drill);mode.paused=paused
    }
    const previous=state.tick, x=state.x
    const input=mode.drill?drillInput(mode.drill,state.frame+1):mode.auto?exhibition(state):{move:Number(pressed.has('KeyD'))-Number(pressed.has('KeyA')),command}
    step(state,input,observe);command=undefined
    if(state.tick===previous){dirty=!!mode.drill||mode.paused||dirty;return false}
    fx.host.advance(1/60)
    backward=state.hero==='run'&&state.x<x
    anchors=undefined;dirty=true
    if(state.at===state.tick) {
      anchors=scene.pose(state,backward)
      contactPoint=contact(fx,state,anchors)
      remember(signalLabel(state.frame,state.signal,contactPoint))
      return true
    }
    if(mode.auto&&state.result&&state.tick-state.at>155)reset(true)
    return false
  }
  function render() {
    anchors??=scene.pose(state,backward)
    scene.draw(state,mode,pressed,anchors)
    const data=canvas.dataset
    data.tick=String(state.tick)
    data.input=String(state.frame)
    data.hammer=state.hammer
    data.age=String(state.age)
    data.drill=mode.drill?.name??''
    if(mode.drill||mode.paused)data.history=mode.history.join(' · ')
    data.freeze=String(state.freeze)
    data.frame=String(state.tick-state.at)
    data.status=[mode.auto?'demo':'play',state.hero,state.weapon,state.boss,state.armor,state.heart,state.hp,state.result??'-'].join(' ')
    data.paused=String(mode.paused)
    data.event=state.signal??''
    data.effects=String(fx.activeCount)
    data.contact=contactPoint?.join(',')??''
    data.tip=anchors.hero.tip.join(',')
    data.core=anchors.beast.core.join(',')
    data.feet=JSON.stringify(anchors.beast.feet)
    data.back=String(stage.getLayer('behind').children[0].children.length)
    dirty=false
  }
  function invalidate(){
    dirty=true
    if(!stage.app.ticker.started)stage.app.start()
  }
  ctx.onDispose(stage.onResize(invalidate))
  // Register before the light pass so moving lamps use this tick's sockets.
  ctx.onDispose(stage.onTick(dt=>{
    if(!scene)return
    if(!mode.paused&&!changing){
      pending+=dt*60
      while(pending>=1){pending--;advance()}
    }
    if(dirty)render()
    // Pixi finishes this tick's light pass and presentation before going idle.
    if(mode.paused)stage.app.stop()
  }))
  scene=await mountScene(service,mode.scene==='kiln')
  ctx.onDispose(scene.destroy)
  if(mode.drill){
    const paused=mode.paused
    review(mode.drill,state.frame,state.hammer)
    mode.paused=paused
  }
  const events=new AbortController(), options={signal:events.signal}
  ctx.onDispose(()=>events.abort())
  function press(id,code,fast=false){
    if(!code||held.has(id)||changing)return
    if(code==='KeyM'){void remount(true);return}
    if(code==='KeyT'){
      const drill=mode.drill??drills[0]
      review(drill,mode.drill?state.frame:drill.at,timings[(timings.indexOf(state.hammer)+1)%timings.length])
    }else if(code==='KeyY'){
      const drill=fast?(mode.drill??drills[0]):drills[(drills.indexOf(mode.drill)+1)%drills.length]
      review(drill,fast?0:drill.at,state.hammer)
    }else if(code==='KeyR'||code==='Enter'){
      reset(code==='Enter');mode.paused=fast
    }
    else if(code==='Space'){mode.paused=!mode.paused;pending=0}
    else if(code==='Period'||code==='KeyN'){
      mode.paused=true;pending=0
      const nextEvent=code==='KeyN'
      // One complete armored cycle can span 221 steps plus hit-stop.
      const count=nextEvent?240:fast?10:1
      for(let i=0;i<count;i++)if(advance()&&nextEvent)break
    }else if(switches[code])mode[switches[code]]=!mode[switches[code]]
    else {
      if(mode.auto)reset(false)
      if(actions[code])command=actions[code]
    }
    held.set(id,code);pressed.add(code);invalidate()
  }
  function release(id){
    const code=held.get(id)
    if(!code)return
    held.delete(id)
    if(![...held.values()].includes(code))pressed.delete(code)
    invalidate()
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!keys.has(e.code))return
    e.preventDefault();if(!e.repeat)press(e.code,e.code,e.shiftKey)
  },options)
  window.addEventListener('keyup',e=>release(e.code),options)
  window.addEventListener('blur',()=>{
    held.clear();pressed.clear();command=undefined
    if(!mode.auto){state.queued=undefined;mode.paused=true}
    if(changing)return
    invalidate()
  },options)
  canvas.addEventListener('webglcontextrestored',invalidate,options)
  canvas.addEventListener('pointerdown',e=>{
    const rect=canvas.getBoundingClientRect(),frame=stage.getLayout()
    const x=(e.clientX-rect.left-frame.offsetX)/frame.scale,y=(e.clientY-rect.top-frame.offsetY)/frame.scale
    const code=y>=9&&y<37&&x>=122&&x<462?(x<240?'KeyT':x<370?'KeyM':'KeyY'):button(x,y,compact.matches)
    if(code){canvas.setPointerCapture(e.pointerId);press(e.pointerId,code)}
  },options)
  canvas.addEventListener('lostpointercapture',e=>release(e.pointerId),options)
  canvas.dataset.scene=mode.scene
  canvas.dataset.software=String(stage.isSoftwareRenderer)
  render()
}

async function mount(swap) {
    if(host){
      const previous=host.require(PIXEL_STAGE_SERVICE).stage, effects=host.require(PIXELFX_SERVICE)
      const texture=previous.getLayer('units').children[0].texture.source
      await host.dispose()
      root.dataset.released=String(texture.destroyed&&!previous.canvas.isConnected&&effects.activeCount===0)
    }
    if(swap){
      mode.scene=mode.scene==='kiln'?'tide':'kiln'
      if(!mode.drill){
        state=encounter(state.hammer);mode.paused=false;mode.auto=true;mode.history.length=0
      }
    }
    const viewport={artWidth:640,artHeight:compact.matches?664:424}
    host=createGameHost({appId:'pixel-combat'})
    host.use(createPixelStagePlugin({host:root,layers,viewport,maxDevicePixelRatio:1,defaultFractionalScaleMode:'nearest'}))
    host.use(createPixelfxPlugin({clock:'manual',autoEmissiveOverlay:false,backLayer:'behind',lightLayer:'glow'}))
    host.use({id:'encounter',requires:[PIXEL_STAGE_SERVICE,PIXELFX_SERVICE],setup})
    await host.start()
}
async function remount(swap) {
  if(changing)return
  changing=true
  try {
    if(swap)await passage(root,mode.scene==='kiln'?'tide':'kiln',()=>mount(true))
    else await mount(false)
    if(host.require(PIXEL_STAGE_SERVICE).stage.viewport.artHeight!==(compact.matches?664:424))await mount(false)
  } finally { changing=false }
}
compact.addEventListener('change',()=>void remount(false))
window.addEventListener('pagehide',e=>{if(!e.persisted)void host?.dispose()})
document.fonts.load('12px bell').then(()=>remount(false))
