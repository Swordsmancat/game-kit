import {pixelAnchor,pixelJoint,pixelDebris,samplePixelPose} from '@game-kit/plugin-pixel-stage/pure'
import {painter,stamp,link} from './actor-paint.mjs'
import {smith} from './actor-smith.mjs'
import {kiln} from './actor-kiln.mjs'

const rad=Math.PI/180
const at=(point,dx,dy,angle=0)=>pixelAnchor(point,angle*rad,dx,dy)
const pose=(keys,t)=>samplePixelPose(keys,t).map(Math.round)
let fox,spider

// Pelvis, spine, gaze, grip, tool pitch, lead foot, brush pitch.
function smithPose(action,t,time,hammer) {
  const breath=Math.sin(time*3), wag=Math.sin(time*3-1)*6
  const rest=[0,-30+breath,7,-3+breath,21,-40+breath,hammer?-56:-34,15,0,4+wag]
  const contact=[7,-31,24,3,34,-49,0,22,0,24]
  switch(action){
    case 'run': {
      const stride=Math.cos(t*2*Math.PI), rise=Math.cos(t*4*Math.PI)
      return [0,-28-rise*3,18+stride*3,-3,23+stride*3,-42-rise*3,-47+stride*7,0,0,-22+rise*7].map(Math.round)
    }
    case 'strike': return pose(hammer?[
      [0,...rest],[.16,-6,-25,-9,-7,9,-58,-100,13,-3,-10],
      [.32,-8,-34,-14,-13,-36,-73,-158,9,-8,-21],
      [.41,-3,-37,3,-10,-12,-87,-135,16,-7,-7],
      [.48,4,-31,20,0,30,-73,-68,21,-1,14],
      [.55,...contact],[.61,...contact],[.73,5,-23,29,10,31,-37,10,22,0,19],
      [.87,3,-26,18,4,24,-33,-20,18,-2,3],[1,...rest]
    ]:[
      [0,...rest],[.27,-6,-24,-5,-7,0,-36,-21,10,-2,-17],
      [.44,1,-28,17,-3,15,-44,-6,19,-2,9],[.55,...contact],[.62,...contact],
      [.78,6,-24,26,5,31,-43,4,22,0,15],[1,...rest]
    ],t)
    case 'swap': return pose([[0,...rest],[.2,-3,-27,-5,4,16,-30,13,15,0,14],
      [.46,-6,-24,-9,9,-9,-29,8,15,0,-14],[.56,-6,-24,-9,9,-9,-29,8,15,0,-14],
      [.8,2,-33,9,-6,22,-51,-53,15,0,13],[1,...rest]],t)
    case 'hurt': return pose([[0,...rest],[.19,-7,-29,-27,-21,5,-48,-69,8,-6,-22],
      [.47,-6,-21,-12,-9,15,-28,-17,14,0,-12],[1,...rest]],t)
    case 'dodge': return pose([[0,...rest],[.15,-4,-22,24,2,22,-29,-9,19,0,19],
      [.36,-8,-23,-21,-11,13,-36,-11,26,-9,-21],[.58,-5,-18,-7,-8,17,-25,2,22,0,-10],
      [.78,-2,-23,14,5,20,-34,-29,16,-3,16],[1,...rest]],t)
    case 'dead': return pose([[0,...rest],[.23,-5,-29,-28,-24,9,-43,-45,12,-5,-21],
      [.52,-4,-15,-15,-5,17,-24,-10,20,0,-13],
      [.76,-2,-15,-81,-51,1,-7,hammer?-15:0,24,0,-7],
      [1,-2,-15,-84,-57,-4,-6,hammer?-17:0,25,0,-6]],t)
    default: return rest.map(Math.round)
  }
}
const strideKeys=[[0,18,0],[.4,-18,0],[.57,-24,-11],[.72,-9,-21],[.89,13,-11],[1,18,0]]
export function drawHero(ctx,{x,y,time=0,action='idle',t=0,weapon='hammer',backward=false}) {
  fox??=smith(painter(ctx))
  x=Math.round(x);y=Math.round(y)
  const run=action==='run', hammer=weapon==='hammer', dying=action==='dead'
  if(run && backward)t=1-t
  const [hx,hy,lean,gaze,gx,gy,angle,fx,fy,wag]=smithPose(action,t,time,hammer)
  const hip=[x+hx,y+hy], head=at(hip,2,-38,lean), grip=[x+gx,y+gy]
  const tip=at(grip,hammer?46:59,0,angle)
  const foot=phase=>at([x,y],...pose(strideKeys,phase%1))
  const rear=run?foot(t+.5):[x-14,y], front=run?foot(t):[x+fx,y+fy]
  const shoulder=at(hip,-5,-20,lean), farShoulder=at(hip,7,-20,lean)
  const brace=hammer && !dying && action!=='swap'
  const free=brace?at(grip,-11,0,angle):at(farShoulder,9,dying?5:17,lean)
  const high=gy<hy-32
  const behind=high && gx<head[0]+9
  const paint=(part,a,angle=0)=>stamp(ctx,part,a,angle)
  function limb(a,b,far,bend,upper,lower) {
    const joint=pixelJoint(a,b,upper,lower,bend)
    joint[1]=Math.min(joint[1],y-7)
    link(ctx,far?fox.farUpper:fox.upper,a,joint,18)
    link(ctx,far?fox.farLower:fox.lower,joint,b,18)
  }
  function leg(start,end,far) {
    limb(start,at(end,0,-7),far,-1,16,15)
    paint(fox.boot,end)
  }
  ctx.save();ctx.imageSmoothingEnabled=false
  paint(fox.tail,at(hip,-6,-1),wag)
  leg(at(hip,3,0),front,true)
  limb(farShoulder,free,true,1,17,17)
  if(!brace)paint(fox.mitt,free)
  leg(at(hip,-4,0),rear,false)
  paint(fox.apron,hip,lean)
  function tool() {
    paint(fox[weapon],grip,angle)
    if(brace)paint(fox.mitt,free,angle)
    paint(fox.mitt,grip,angle)
  }
  if(high)limb(shoulder,grip,false,-1,17,17)
  if(behind)tool()
  const blink=dying && t>.25 || action==='hurt' && t<.43 || action==='idle' && time%3.7>3.59
  paint(blink?fox.blink:fox.face,head,gaze)
  if(!high)limb(shoulder,grip,false,1,17,17)
  if(!behind)tool()
  ctx.restore()
  return {grip,tip,head,heel:at(rear,0,-2),feet:[rear,front]}
}

// Abdomen displacement and roll, mask offset and tilt, claw, lance, leg fold.
const high=[13,-22,9,-56,-15,13,-161,-152,48,-97,-45,-22,0]
const low=[-21,14,-12,-68,3,-13,-165,-48,0,-141,-40,-12,0]
const pull=[19,-5,7,-58,1,8,13,-65,-41,-153,-58,6,0]
const thrust=[-28,14,-13,-69,4,-11,-31,-42,-10,-238,-40,-6,0]
function kilnPose(action,t,time,broken) {
  const breath=Math.sin(time*(broken?3.1:2.2)), sway=Math.cos(time*2)
  const rest=[sway*2,breath*3,0,-66,breath*2-2,sway*3,...(broken?[-21,-54+breath*3,-18,-150,-32,-18]:[-92,-48,0,-107,-51,-18]),0]
  const lift=broken?pull:high, strike=broken?thrust:low
  switch(action){
    case 'windup': return pose([[0,...rest],broken?
      [.32,-9,9,-6,-69,6,-8,-20,-46,-15,-172,-28,-14,0]:
      [.23,-8,9,-6,-69,5,-6,-97,-48,0,-116,-48,-15,0],
      [.84,...lift],[1,...lift]],t)
    case 'slam': return t<.5?pose([[0,...lift],[1,...strike]],(t*2)**1.7):pose([[.5,...strike],broken?
      [.68,-23,9,-9,-67,2,-9,-32,-47,-11,-226,-45,-7,0]:
      [.68,-15,6,-6,-66,2,-8,-165,-48,0,-135,-46,-15,0],[1,...strike]],t)
    case 'recover':return pose([[0,...strike],broken?
      [.53,-6,1,0,-66,-4,3,-15,-60,-22,-175,-57,-14,0]:
      [.54,-8,0,-4,-68,-2,-4,-133,-68,9,-112,-54,-19,0],[.78,...rest],[1,...rest]],t)
    case 'break':return pose([[0,...kilnPose('idle',0,time,false)],
      [.24,18,-14,13,-55,-9,16,-64,-73,-19,-111,-55,-15,0],
      [.48,10,-4,7,-59,-6,11,-16,-80,-41,-112,-43,-16,0],
      [.77,-9,11,-8,-69,6,-6,-25,-41,-6,-154,-28,-20,0],[1,...rest]],t)
    case 'hurt':return pose([[0,...rest],[.29,14,-8,9,-58,-6,11,-78,-52,-8,-108,-54,-15,0],[1,...rest]],t)
    case 'dead':return pose([[0,...rest],[.22,17,-17,13,-54,-10,17,-2,-74,-41,-128,-55,-15,0],
      [.65,-8,46,-19,-71,1,-21,-28,-24,-4,-181,-11,-9,60],
      [.76,-3,39,-13,-70,-1,-17,-29,-30,-8,-174,-15,-11,51],
      [1,-9,47,-21,-72,1,-23,-31,-26,-4,-182,-11,-9,63]],t)
    default:return rest.map(Math.round)
  }
}

// Six planted walking legs. The two front limbs carry the porcelain cap and
// the counter lance. The points under the knees stay fixed during recoil.
const legs=[[-58,-105,-97,-45], [9,1,-127,-14], [84,108,-131,33],
  [131,105,-97,44], [66,56,-77,14], [-12,-35,-81,-22]]
const eject=[[-126,286,40,-5],[116,392,42,4],[39,215,43,7],[-76,108,45,-7]]
export function drawTitan(ctx,{x,y,time=0,action='idle',t=0,broken=false}) {
  spider??=kiln(painter(ctx))
  x=Math.round(x);y=Math.round(y)
  const [dx,dy,roll,nx,ny,pitch,cx,cy,turn,sx,sy,angle,fold]=kilnPose(action,t,time,broken)
  const body=[x+23+dx,y-99+dy],head=at(body,nx,ny),claw=[x+cx,y+cy],point=[x+sx,y+sy]
  const heart=at(body,-116,50-Math.round(fold*.38)), core=broken?heart:claw
  const fist=broken?point:at(claw,-19,25,turn)
  const cold=action==='dead' && t>=.64, feet=[]
  const paint=(part,a,angle=0)=>stamp(ctx,part,a,angle)
  const beam=(a,b,part=spider.leg)=>link(ctx,part,a,b,60)
  function leg(i) {
    const [fx,kx,ky,hx]=legs[i], far=i<3
    const knee=[x+kx+Math.round(dx*.48),y+ky+Math.round(fold*.81)], foot=[x+fx,y]
    feet.push(foot)
    beam(at(body,hx,26,roll),knee,far?spider.rear:spider.leg)
    link(ctx,far?spider.toe:spider.shin,knee,foot,61)
    paint(far?spider.rearHinge:spider.hinge,knee)
  }
  ctx.save();ctx.imageSmoothingEnabled=false
  leg(0);leg(1);leg(2)
  const barb=at(point,77,0,angle), root=at(body,-43,8,roll)
  const elbow=pixelJoint(root,barb,73,72,1)
  beam(root,elbow,spider.rear);beam(elbow,barb,spider.rear)
  const hot=broken && (action==='slam'||action==='windup' && t>.46||action==='recover' && t<.45)
  paint(hot?spider.hotFang:spider.fang,point,angle)
  paint(spider.pot,body,roll)
  leg(3);leg(4);leg(5)
  const shoulder=at(body,-29,19,roll)
  beam(shoulder,heart,spider.rear)
  paint(cold?spider.coldMask:spider.mask,head,pitch)
  paint(cold||!broken?spider.coldHeart:spider.heart,heart)
  const joint=pixelJoint(shoulder,claw,77,71,-1)
  joint[1]=Math.min(y-28,Math.max(joint[1],head[1]+21))
  beam(shoulder,joint);beam(joint,claw);paint(spider.hinge,joint)
  paint(broken?spider.brokenClaw:spider.claw,claw,turn)
  if(!broken)paint(spider.shell,claw,turn)
  if(action==='break' && t<1){
    for(let i=0;i<eject.length;i++){
      const piece=pixelDebris([x-92,y-48],t,...eject[i])
      paint(spider.shards[i],[piece.x,piece.y],piece.angle/rad)
    }
  }
  ctx.restore()
  return {core,fist,head,feet}
}
