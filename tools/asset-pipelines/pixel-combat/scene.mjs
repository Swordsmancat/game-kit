import { Sprite, Texture, Graphics } from 'pixi.js'
import { createContactShadowLayer } from '@game-kit/plugin-pixel-stage'
import { dangerStart, ground, beastDuration, bossX, heroDuration } from '../tide-bell/src/core/battle.ts'
import { layer, harborLayers } from '../tide-bell/quay.mjs'
import { drawTitan } from '../tide-bell/titan.mjs'
import { drawHero } from '../tide-bell/hero.mjs'
import { hud } from '../tide-bell/hud.mjs'
import { scenery } from '../snow-kiln/scenery.mjs'
import * as porcelain from '../snow-kiln/actors.mjs'

export const layers = ['backdrop','floor','groundMark','behind','units','fx','lighting','glow','foreground','hud']
  .map(name => ({name, space:['behind','fx','lighting','glow'].includes(name)?'native':'pixel'}))

// Canvas provides editable pixel surfaces only. Pixel Stage owns compositing, scaling and camera space.
export async function mountScene(service, kiln) {
  const {stage}=service, height=stage.viewport.artHeight
  const actors=kiln?porcelain:{drawTitan,drawHero}
  const art=kiln?await scenery():await harborLayers()
  function add(name,source,dynamic=false) {
    const texture=Texture.from(source,true)
    texture.dynamic=dynamic
    stage.trackPixelSource(texture.source,'nearest')
    return stage.getLayer(name).addChild(new Sprite(texture))
  }
  function surface(name,h=360,dynamic=false) {
    const ctx=layer(640,h), sprite=add(name,ctx.canvas,dynamic)
    return {ctx,sprite,clear:()=>ctx.clearRect(0,0,640,ctx.canvas.height),upload:()=>sprite.texture.source.update()}
  }
  const sky=add('backdrop',art.sky)
  const far=art.far?add('backdrop',art.far):null
  if(!far)sky.width=648
  // Cropping changes nearest-neighbor rounding at fractional scales. Keep the original UVs there.
  const motionHeight=layout=>layout.pixelExact?(kiln?274:42):360
  const motion=surface('backdrop',motionHeight(stage.getLayout()),true)
  let lastMotionTick, lastDrift
  function fitMotion(layout){
    motion.sprite.y=!kiln&&layout.pixelExact?230:0
    if(motion.sprite.texture.source.resize(640,motionHeight(layout))){
      motion.ctx.imageSmoothingEnabled=false
      lastMotionTick=undefined
    }
  }
  fitMotion(stage.getLayout())
  const offResize=stage.onResize(fitMotion)
  add('floor',art.floor)
  const shadow=createContactShadowLayer(stage,{color:0x160e2d,baseAlpha:.6})
  const warning=stage.getLayer('groundMark').addChild(new Graphics())
  const body=surface('units'), controls=surface('hud',height), hudCache={}
  let lastPose
  const near=add('foreground',art.front)
  const source={x:0,y:kiln?216:134,radius:kiln?104:94,squash:.95,intensity:kiln?.23:.34,color:0xff7b38}
  const reflection={x:0,y:288,radius:94,squash:.16,intensity:.26,color:0xff9747}
  const heart={x:0,y:0,radius:62,squash:.85,intensity:0,color:0xff5815}
  const lights=[source,reflection,heart]
  const lamps=kiln?[[8,174],[195,158],[247,180],[63,47]]:[[21,231],[619,231]]
  for(const [x,y] of lamps)lights.push({x,y,radius:kiln?30:62,squash:1,intensity:kiln?.25:.57,color:0xff932d})
  const light=service.createLightPass({ambient:0,blend:'add',lights})
  const supports=[{id:'hero',x:0,y:ground-1,radiusX:32,radiusY:4},{id:'beast',x:bossX,y:ground-1,radiusX:kiln?122:103,radiusY:6}]
  function background(s,depth) {
    const drift=depth?Math.round((162-s.x)/38):0
    near.visible=depth;near.x=drift*3
    motion.sprite.visible=depth
    if(far)far.x=drift
    else sky.x=drift-4
    source.x=reflection.x=(kiln?112:244)+drift
    if(kiln)for(let i=0;i<lamps.length;i++)lights[i+3].x=lamps[i][0]+drift
    if(!depth)return
    const tick=stage.reducedMotion?0:s.tick
    if(lastMotionTick===tick&&(kiln||lastDrift===drift))return
    lastMotionTick=tick;lastDrift=drift
    const p=motion.ctx,t=tick/60
    motion.clear()
    if(kiln){
      p.fillStyle='#d7f1ffa6'
      for(let i=1;i<=120;i++){
        const speed=14+(i%7)*4
        const x=(i*191+t*speed*.53+8*Math.sin(i+t*.8)+640)%640
        p.fillRect(Math.floor(x),Math.floor((i*37+t*speed)%274),i%7?1:2,1)
      }
    }else{
      for(let y=230;y<272;y+=2){
        const dx=Math.round((1+(y-230)/20)*Math.sin(y*1.7+t*2.1))
        p.drawImage(art.sky,12-drift+dx,y,616,2,12,y-motion.sprite.y,616,2)
      }
    }
    motion.upload()
  }
  function pose(s,backward) {
    const time=s.tick/60
    body.clear()
    const beast=actors.drawTitan(body.ctx,{x:bossX,y:ground,time,action:s.boss,t:s.phase/beastDuration(s),broken:!s.armor})
    const hero=actors.drawHero(body.ctx,{x:s.x,y:ground,time,action:s.hero,t:s.age/heroDuration(s),weapon:s.weapon,backward})
    return {beast,hero}
  }
  function draw(s,mode,pressed,anchors) {
    background(s,mode.depth)
    if(supports[0].x!==s.x){supports[0].x=s.x;shadow.draw(supports)}
    warning.clear()
    if(s.boss==='windup'||(s.boss==='slam'&&s.phase<beastDuration(s)/2)){
      const start=dangerStart(s), width=390-start, progress=s.boss==='slam'?1:s.phase/beastDuration(s)
      warning.rect(start,284,width,11).fill({color:0xb31d34,alpha:.82})
      for(let x=start+5;x<386;x+=12)warning.poly([x-3,291,x,286,x+3,291]).fill(0xffb955)
      warning.rect(start,293,Math.round(width*progress),2).fill(0xffef85)
    }
    if(lastPose!==anchors){body.upload();lastPose=anchors}
    const [x,y]=anchors.beast.core
    heart.x=x;heart.y=y;heart.intensity=s.armor||s.boss==='dead'?0:.5+.08*Math.sin(s.tick/9)
    stage.getLayer('lighting').visible=mode.light
    stage.getLayer('glow').visible=mode.fx&&mode.light
    stage.getLayer('behind').visible=stage.getLayer('fx').visible=mode.fx
    if(hud(controls.ctx,s,mode,pressed,hudCache))controls.upload()
  }
  return {draw,pose,destroy(){offResize();shadow.destroy();light.destroy()}}
}
