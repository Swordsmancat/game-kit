import { critHit, hitSpark, heavyLanding } from '@game-kit/plugin-pixelfx/fx/impacts'
import { ground } from '../tide-bell/src/core/battle.ts'

const cold=['#25153d','#214365','#327aa0','#4adfcf','#7dffef','#c9fff9','#ffffff']
const hot=['#382039','#843541','#ec5336','#ff923d','#ffcd5c','#fff5ac','#ffffff']

// The module pivot is at ground level. Its flash sits `height` pixels above that pivot.
export function contact(fx,s,{hero,beast}) {
  const seed=s.tick, signal=s.signal
  if(['dent','guard','cut','break','win'].includes(signal)) {
    const hard=signal==='break'||signal==='win'
    const [x,y]=hero.tip, height=hard?48:30
    fx.play(hard?critHit:hitSpark,{x,y:y+height,height,seed,light:.8,
      palette:signal==='cut'||signal==='guard'?cold:hot})
    return [x,y]
  }
  if(signal==='hurt'||signal==='lost') {
    fx.play(hitSpark,{x:s.x,y:ground-14,height:29,flip:true,palette:hot,seed})
  }
  if(s.armor&&signal!=='miss') {
    fx.play(heavyLanding,{x:beast.fist[0],y:ground,seed,stone:'#61577e'})
  }
  return null
}
