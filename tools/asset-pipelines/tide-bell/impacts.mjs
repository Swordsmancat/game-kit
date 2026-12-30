import { createFrame, createFx, clearFrame } from '../../../packages/plugin-pixelfx/vendor/src/core/fx.js'
import * as spark from '../../../packages/plugin-pixelfx/vendor/src/fx/impacts/hit-spark.js'
import * as critical from '../../../packages/plugin-pixelfx/vendor/src/fx/impacts/crit-hit.js'
import * as landing from '../../../packages/plugin-pixelfx/vendor/src/fx/impacts/heavy-landing.js'
import { layer } from './quay.mjs'
import { ground, bossX } from './src/core/battle.ts'

const cool=['#25153d','#214365','#327aa0','#4adfcf','#7dffef','#c9fff9','#ffffff']
const amber=['#382039','#843541','#ec5336','#ff923d','#ffcd5c','#fff5ac','#ffffff']
function burst(module,x,y,options) {
  const {size:[w,h],origin:[u,v]}=module.meta
  const fx=createFx(module,{light:.66,...options})
  const plane=createFrame(w,h,-u,-v), pixels=layer(w,h), light=layer(w,h)
  const rgba=new ImageData(new Uint8ClampedArray(plane.color.buffer),w,h)
  const shine=new ImageData(new Uint8ClampedArray(plane.light.buffer),w,h)
  const left=x-u, top=y-v+(options.height??0)
  return {
    advance(){fx.update(1/60);return fx.done()},
    draw(p,side,lit){
      if(side==='back' && module!==landing)return
      fx.draw(clearFrame(plane),side)
      pixels.putImageData(rgba,0,0);p.drawImage(pixels.canvas,left,top)
      if(!lit)return
      for(let i=0;i<plane.light.length;i++) if(plane.light[i])plane.light[i]|=0xff000000
      light.putImageData(shine,0,0)
      p.save();p.globalCompositeOperation='lighter';p.drawImage(light.canvas,left,top);p.restore()
    }
  }
}
export function impacts(){
  const list=[]
  return {
    next(s){
      for(let i=list.length-1;i>=0;i--) if(list[i].advance())list.splice(i,1)
      if(s.at!==s.tick)return
      const seed=s.tick
      switch(s.signal){
        case 'break': case 'win': case 'dent': case 'guard': case 'cut': {
          const hard=s.signal==='break'||s.signal==='win'
          list.push(burst(hard?critical:spark,bossX-95,ground-48,{height:hard?48:30,seed,palette:s.signal==='cut'||s.signal==='guard'?cool:amber}))
          break
        }
        case 'lost': case 'hurt':
          list.push(burst(spark,s.x,ground-43,{height:29,seed,palette:amber,flip:true}))
          // The broken beast thrusts above ground. Only the armored fist raises dust.
        case 'floor': case 'evade':
          if(s.armor)list.push(burst(landing,bossX-184,ground,{seed,stone:'#645675'}))
      }
    },
    draw(p,side,lit){for(const fx of list)fx.draw(p,side,lit)}
  }
}
