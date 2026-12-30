import { createGameHost } from '@game-kit/core'
import { createPixelStagePlugin, PIXEL_STAGE_SERVICE } from '@game-kit/plugin-pixel-stage'
import { createPixelfxPlugin, PIXELFX_SERVICE } from '@game-kit/plugin-pixelfx'
import { encounter, step, exhibition } from '../tide-bell/src/core/battle.ts'
import { button } from '../tide-bell/hud.mjs'
import { layers, mountScene } from './scene.mjs'
import { contact } from './contacts.mjs'

const root=document.querySelector('main')
const compact=matchMedia('(max-width:639px) and (orientation:portrait)')
const actions={KeyJ:'strike',KeyK:'dodge',KeyL:'swap'}
const switches={KeyF:'fx',KeyG:'depth',KeyH:'light'}
const keys=new Set(['Space','Period','KeyN','KeyR','Enter','KeyA','KeyD','KeyM',...Object.keys(actions),...Object.keys(switches)])
const mode={scene:'kiln',auto:true,paused:false,fx:true,light:true,depth:true}
let state=encounter(), host, changing=false

async function setup(ctx) {
  const service=ctx.require(PIXEL_STAGE_SERVICE), fx=ctx.require(PIXELFX_SERVICE)
  const {stage}=service, {canvas}=stage
  const held=new Map(), pressed=new Set()
  let scene, command, anchors, contactPoint, pending=0, backward=false, dirty=true
  function reset(auto) {
    state=encounter();mode.auto=auto;mode.paused=false
    pending=0;command=anchors=contactPoint=undefined;backward=false
    fx.clear();held.clear();pressed.clear();dirty=true
  }
  function advance() {
    const previous=state.tick, x=state.x
    const input=mode.auto?exhibition(state):{move:Number(pressed.has('KeyD'))-Number(pressed.has('KeyA')),command}
    step(state,input);command=undefined
    if(state.tick===previous)return false
    fx.host.advance(1/60)
    backward=state.hero==='run'&&state.x<x
    anchors=undefined;dirty=true
    if(state.at===state.tick) {
      anchors=scene.pose(state,backward)
      contactPoint=contact(fx,state,anchors)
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
    if(!mode.paused){
      pending+=dt*60
      while(pending>=1){pending--;advance()}
    }
    if(dirty)render()
    // Pixi finishes this tick's light pass and presentation before going idle.
    if(mode.paused)stage.app.stop()
  }))
  scene=await mountScene(service,mode.scene==='kiln')
  ctx.onDispose(scene.destroy)
  const events=new AbortController(), options={signal:events.signal}
  ctx.onDispose(()=>events.abort())
  function press(id,code,fast=false){
    if(!code||held.has(id)||changing)return
    if(code==='KeyM'){void remount(true);return}
    if(code==='KeyR'||code==='Enter'){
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
    held.clear();pressed.clear();state.queued=command=undefined
    if(!mode.auto)mode.paused=true
    invalidate()
  },options)
  canvas.addEventListener('webglcontextrestored',invalidate,options)
  canvas.addEventListener('pointerdown',e=>{
    const rect=canvas.getBoundingClientRect(),frame=stage.getLayout()
    const x=(e.clientX-rect.left-frame.offsetX)/frame.scale,y=(e.clientY-rect.top-frame.offsetY)/frame.scale
    const code=x>=248&&x<392&&y>=9&&y<37?'KeyM':button(x,y,compact.matches)
    if(code){canvas.setPointerCapture(e.pointerId);press(e.pointerId,code)}
  },options)
  canvas.addEventListener('lostpointercapture',e=>release(e.pointerId),options)
  canvas.dataset.scene=mode.scene
  canvas.dataset.software=String(stage.isSoftwareRenderer)
  render()
}

async function remount(swap) {
  if(changing)return
  changing=true
  try {
    if(host){
      const previous=host.require(PIXEL_STAGE_SERVICE).stage, effects=host.require(PIXELFX_SERVICE)
      const texture=previous.getLayer('units').children[0].texture.source
      await host.dispose()
      root.dataset.released=String(texture.destroyed&&!previous.canvas.isConnected&&effects.activeCount===0)
    }
    if(swap){
      mode.scene=mode.scene==='kiln'?'tide':'kiln'
      state=encounter();mode.paused=false;mode.auto=true
    }
    const viewport={artWidth:640,artHeight:compact.matches?664:424}
    host=createGameHost({appId:'pixel-combat'})
    host.use(createPixelStagePlugin({host:root,layers,viewport,maxDevicePixelRatio:1,defaultFractionalScaleMode:'nearest'}))
    host.use(createPixelfxPlugin({clock:'manual',autoEmissiveOverlay:false,backLayer:'behind',lightLayer:'glow'}))
    host.use({id:'encounter',requires:[PIXEL_STAGE_SERVICE,PIXELFX_SERVICE],setup})
    await host.start()
  } finally { changing=false }
}
compact.addEventListener('change',()=>void remount(false))
window.addEventListener('pagehide',e=>{if(!e.persisted)void host?.dispose()})
document.fonts.load('12px bell').then(()=>remount(false))
