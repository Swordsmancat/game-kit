import { pixelAnchor as anchor, cyclePixelPose as cyclePose, pixelJoint as joint, samplePixelPose as samplePose, pixelDebris } from '@game-kit/plugin-pixel-stage/pure'
import { balance, stamp } from './titan-rig.mjs'
import { makePlates } from './titan-plates.mjs'

let kit
const rad = Math.PI / 180
// Weight on the leading foot, spine height, shoulder roll, neck dx/dy/pitch,
// wrist x/y/roll, harpoon x/y/pitch, jaw opening and loose cloth swing.
const guard = [.66,-121,  0, -80,-17,  0, -92,-48,  0, -107,-51,-18,  0,  0]
const open  = [.82,-111, -8, -77,-16, -5, -21,-54,-18, -150,-32,-18, -8, 14]
const lift  = [.44,-132, 16, -69,-23,  9,-161,-152,48,  -97,-45,-22,-10,-14]
const smash = [1.1, -94,-18, -78,-11,-14,-165,-48,  0, -141,-40,-12,-21, 26]
const brace = [.47,-103, 11, -79,-14,  8,  13,-65,-41, -153,-58,  6,-14, -9]
const stab  = [1.2, -91,-22, -76,-12,-12, -31,-42,-10, -238,-40, -6,-25, 33]
const delays = [0,0,.025,.055,.06,.07,.05,.07,.09,.015,.04,.07,.10,.12]
const idleShift = [0,.06,.14,.10,.16,.22,.04,.08,0,.09,.12,.12,.24,.32]
const loaded = [.043,4,2,2,3,2,0,0,0,2,2,2,3,7]
const unloaded = [.043,5,2,2,3,2,3,3,4,2,2,2,3,7]

function breathing(time, broken) {
  const cycles = time * (broken ? 2.5 : 1.8) / (Math.PI*2)
  const turn = (time % 6.4) / 6.4
  const sniff = turn < .7 ? 0 : Math.sin((turn-.7)/.3 * Math.PI)**4
  const pose = cyclePose(broken ? open : guard,broken ? unloaded : loaded,idleShift,cycles)
  pose[3] -= 4*sniff
  pose[4] -= 5*sniff
  pose[5] += 6*sniff
  pose[12] -= 12*sniff
  return pose
}

function motion(action, t, time, broken) {
  const rest = action === 'slam' ? null : breathing(time,broken)
  const top = broken ? brace : lift
  const hit = broken ? stab : smash
  switch (action) {
    case 'windup': return samplePose([
      [0,...rest],
      broken ? [.38,.89,-99,-14,-80,-15,-9,-17,-44,-21,-169,-29,-16,-21,27]
        : [.24,.78,-109,-7,-81,-16,-6,-99,-48,0,-116,-48,-15,-5,12],
      broken ? [.82,.43,-106,13,-77,-13,10,13,-64,-40,-148,-56,4,-14,-7]
        : [.76,.39,-135,14,-72,-24,12,-156,-133,37,-102,-48,-21,-15,-4],
      [1,...top],
    ],t,delays)
    case 'slam': {
      if (t <= .5) return samplePose([[0,...top],[1,...hit]],(t*2)**1.65,delays)
      return samplePose([[0,...hit],
        broken ? [.31,1.14,-96,-16,-78,-10,-10,-33,-49,-14,-225,-44,-7,-17,19]
          : [.31,1.04,-102,-12,-79,-12,-10,-165,-48,0,-139,-43,-13,-12,15],
        [1,...hit]],t*2-1,delays)
    }
    case 'recover': return samplePose([[0,...hit],
      broken ? [.53,.94,-119,2,-78,-14,2,-15,-60,-22,-175,-57,-14,-11,9]
        : [.62,.77,-117,-5,-82,-17,-3,-124,-63,7,-114,-52,-21,-4,4],
      [1,...rest]],t,delays)
    case 'break': return samplePose([[0,...breathing(time,false)],
      [.2,.37,-134,16,-72,-21,12,-79,-67,-8,-95,-54,-14,-27,-16],
      [.49,.53,-126,10,-73,-19,9,-19,-86,-48,-110,-50,-14,-23,-6],
      [.78,.94,-102,-14,-79,-12,-10,-23,-41,-5,-153,-29,-18,-20,31],
      [1,...rest]],t,delays)
    case 'hurt': return samplePose([[0,...rest],
      broken ? [.22,.51,-124,11,-75,-21,8,-1,-68,-32,-131,-37,-13,-22,-5]
        : [.22,.47,-126,9,-75,-21,7,-80,-53,-7,-102,-52,-14,-17,-8],
      [1,...rest]],t,delays)
    case 'dead': return samplePose([[0,...rest],
      [.23,.44,-126,17,-66,-22,19,1,-72,-35,-123,-54,-20,-27,-14],
      [.66,.94,-74,-26,-82,17,-20,-43,-43,-15,-190,-14,-10,-12,40],
      [.76,.91,-82,-19,-82,13,-16,-42,-43,-18,-186,-17,-9,-10,29],
      [1,1.02,-72,-28,-82,17,-23,-46,-40,-9,-192,-13,-9,-4,40]],t,delays)
    default: return rest
  }
}

function shaft(ctx, a, b) {
  stamp(ctx,kit.link,a,Math.atan2(a[0]-b[0],b[1]-a[1]))
}

function leg(ctx, hip, sole, bend) {
  const ankle = [sole[0]+2,sole[1]-21]
  const knee = joint(hip,ankle,48,47,bend)
  shaft(ctx,hip,knee)
  shaft(ctx,knee,ankle)
  stamp(ctx,bend > 0 ? kit.foot : kit.farFoot,sole)
  stamp(ctx,bend > 0 ? kit.knee : kit.farKnee,knee,bend*(knee[0]-sole[0])*.007)
}

const spread = [[-119,-285,2.8],[74,-405,4.6],[-30,-126,-3.2]]
function fallingPlates(ctx, at, t) {
  const size = Math.min(1,(1-t)*3)
  if (size < .25) return
  for (let i = 0; i < spread.length; i++) {
    const [dx,dy,rotation] = spread[i]
    const piece = pixelDebris(at,t,dx,-dy,44,rotation)
    ctx.save()
    ctx.translate(piece.x,piece.y)
    ctx.scale(size,size)
    stamp(ctx,kit.shards[i],[0,0],piece.angle)
    ctx.restore()
  }
}

export function drawTitan(ctx,{x,y,action='idle',t=0,time=0,broken=false}) {
  kit ??= makePlates(ctx)
  x = Math.round(x)
  y = Math.round(y)
  const [weight,height,roll,nx,ny,pitch,wx,wy,wrist,sx,sy,tilt,gape,swing] = motion(action,t,time,broken)
  const feet = [[x+7,y],[x+73,y]]
  const torso = balance(...feet,weight,-34,height)
  const shoulder = anchor(torso,roll*rad,-9,-10)
  const head = anchor(torso,0,nx,ny)
  const hand = [x+Math.round(wx),y+Math.round(wy)]
  const tip = [x+Math.round(sx),y+Math.round(sy)]
  const strike = anchor(hand,wrist*rad,-19,25)
  const split = action === 'break'
  const damage = split ? Math.min(1,t/.33) : Number(broken)
  const collapse = action === 'dead' ? Math.max(0,Math.min(1,(t-.23)/.43)) : 0
  const cold = action === 'dead' && t >= .65
  const heart = anchor(torso,0,-80,Math.min(58,-40-height))
  const plate = anchor(hand,wrist*rad,-3,0)
  const core = damage === 1 ? heart : damage === 0 ? plate : balance(heart,plate,damage,0,0)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  const rear = anchor(torso,roll*rad,49,28)
  const hip = anchor(torso,roll*rad,20,32-14*collapse)
  leg(ctx,rear,feet[1],-1)
  const haft = anchor(tip,tilt*rad,98,0)
  const far = anchor(torso,0,-50,10)
  const crook = joint(far,haft,58,55,-1)
  crook[1] = Math.min(crook[1],y-26)
  shaft(ctx,far,crook)
  shaft(ctx,crook,haft)
  const hot = broken && ((action === 'windup' && t > .48) || action === 'slam' || (action === 'recover' && t < .4))
  stamp(ctx,hot ? kit.hotBarb : kit.barb,tip,tilt*rad)
  stamp(ctx,kit.back,torso,roll*rad*.55)
  stamp(ctx,kit.pennant,anchor(torso,roll*rad*.55,54,20-20*collapse),(swing-50*collapse)*rad)
  leg(ctx,hip,feet[0],1)
  shaft(ctx,anchor(torso,0,-53,15),heart)
  if (damage > 0) stamp(ctx,cold ? kit.coldHeart : kit.heart,heart,roll*rad*.55)
  // The plated arm retracts when its shell separates. Its broken socket
  // hangs in front of the ribs while the other arm carries the harpoon.
  const elbow = joint(shoulder,hand,69,66,-1)
  // Keep the elbow below the eye as the arm folds upwards. The bracer
  // slides over the wrist side of the telescoping forearm during extension.
  elbow[1] = Math.max(elbow[1],Math.min(head[1]+38,y-33))
  shaft(ctx,shoulder,elbow)
  stamp(ctx,kit.crescent,head,pitch*rad)
  stamp(ctx,kit.jaw,anchor(head,pitch*rad,-5,14),(pitch+gape)*rad)
  stamp(ctx,cold ? kit.coldMask : kit.mask,head,pitch*rad)
  shaft(ctx,elbow,hand)
  if (!damage) shaft(ctx,hand,elbow)
  stamp(ctx,kit.knee,elbow,roll*rad)
  if (damage > 0) stamp(ctx,kit.fracture,hand,wrist*rad)
  stamp(ctx,kit.chime,anchor(shoulder,roll*rad,32,20),(swing*1.3+roll)*rad)
  stamp(ctx,kit.bell,shoulder,roll*rad)
  if (!damage) {
    stamp(ctx,kit.claws,anchor(hand,wrist*rad,0,25),wrist*rad)
    stamp(ctx,kit.shield,hand,wrist*rad)
  } else if (split && t < 1) {
    fallingPlates(ctx,[x-92,y-48],t)
  }
  ctx.restore()
  return {core,fist:broken ? tip : strike,head,feet}
}
