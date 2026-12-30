import { DataTexture, MathUtils, Mesh, NearestFilter, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { tags, type Site } from '../scene';
import * as art from '../v2/garb';
import * as gestures from './gestures';

// Drawing coordinates start at the crown, Y down. Leave four pixels above
// the passing pose and three below the planted heels for the dipping toe.
const width = 80, sole = 60, below = 3, height = sole + 4 + below, pixel = 1.32 / sole;
const ankle = 18, palmX = -14;
export const toeReach = (ankle - 3 + 7.5) * pixel;
const { smoothstep, clamp, lerp } = MathUtils;
const turns = [0, 1, 2, 1, 0, -1, -2, -1];
const shade:Record<string,string> = {
  H:'J', J:'j', j:'g', g:'t', t:'u', S:'L', L:'M', M:'D', D:'h',
  G:'z', z:'e', e:'n', n:'p', p:'h', f:'b', b:'m', m:'s', s:'p',
};
const { round, abs, sin, cos, PI } = Math;

export function ranger(site:Site) {
  // Compose a single cutout when a drawing changes. Fixed UVs and one world
  // transform in all three passes, including the reflected view from below.
  const rgba = new Uint8Array(width * height * 4);
  const map = new DataTexture(rgba, width, height);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.generateMipmaps = false;
  site.textures.add(map);
  const geometry = new PlaneGeometry(width * pixel, height * pixel);
  geometry.translate(0, (height / 2 - below) * pixel, 0);
  const actor = new Mesh(geometry, site.paint({map, surfaceTag:tags.person, alphaTest:.5, doubleSided:true}));
  actor.castShadow = true;
  site.scene.add(actor);
  const tip = new Vector3(), socket = new Vector3();

  function dot(x:number, y:number, key:string, far=false) {
    const rgb = art.palette[far ? shade[key] ?? key : key]!;
    const i = ((sole + below - 1 - y) * width + width / 2 + x) * 4;
    rgba[i] = rgb >> 16;
    rgba[i+1] = rgb >> 8;
    rgba[i+2] = rgb;
    rgba[i+3] = 255;
  }
  function row(x:number, y:number, keys:string, far=false, interior=false) {
    for (let i=0; i<keys.length; i++) {
      const key = keys[i]!;
      if (key !== '.' && !(interior && key === 'k')) dot(x+i, y, key, far);
    }
  }
  function stamp(x:number, y:number, rows:string[], far=false, interior=false) {
    for (const keys of rows) row(x, y++, keys, far, interior);
  }
  // Lay down a continuous contour before filling the folds of a moving limb.
  function sweep(x:number, y:number, endX:number, endY:number, brush:string[], far:boolean) {
    const dx=endX-x, dy=endY-y, steps=Math.max(1,abs(dx),abs(dy));
    const left=brush.length >> 1;
    for (let pass=0; pass<2; pass++) {
      for (let i=0; i<=steps; i++) {
        stamp(x-left+round(dx*i/steps), y-left+round(dy*i/steps), brush, far, pass===1);
      }
    }
  }

  // Two lengths of cloth share a knot. The short end hangs lower while the
  // long one catches a travelling wave, with a woven stripe just before the fork.
  function scarf(x:number, y:number, phase:number, stride:number, sitting:number, turn:number, lag:number) {
    const length = 28 - abs(turn)*4 + round(2*stride-sitting*3);
    for (let i=0; i<=length-6; i++) {
      const t = i/(length-6);
      const top = y + round(t*(9+sitting*3+2*sin(phase-i*.25)+lag*t*.55));
      dot(x-i,top,'d');
      dot(x-i,top+1,'v');
      dot(x-i,top+2,i===length-9 ? 'o' : 'v');
      if (i<length-7) dot(x-i,top+3,'d');
    }
    for (let i=0; i<=length; i++) {
      const t = i/length;
      const top = y + round(t*(4*(1-stride+sitting)+3*sin(phase-i*.28)+lag*t) + 1.4*sin(t*PI*2));
      const stripe = i===length-5 || i===length-7;
      dot(x-i,top,'d');
      dot(x-i,top+1,stripe ? 'F' : 'o');
      if (i<length) dot(x-i,top+2,stripe ? 'o' : 'a');
      if (i<length-1) dot(x-i,top+3,stripe ? 'o' : 'a');
      if (i<length-2 || i===length-1) dot(x-i,top+4,'v');
      if (i<length-1) dot(x-i,top+5,'d');
    }
  }

  // Near heel strikes at 0, far heel at PI. The planted boot travels linearly
  // through stance. The other foot rolls off the toe before passing the knee.
  function leg(far:boolean, turn:number, step:number, stop:number, sit:number, hipX:number, hipY:number, dip:number) {
    const side = far ? 1 : -1;
    const along = turn===0 ? 1 : abs(turn)===1 ? .72 : 0;
    const spread = turn===0 ? side : side*turn*2;
    const phase = (step + (far ? 8 : 0)) & 15;
    const swing = phase>8;
    const travel = swing ? -12*cos((phase-8)*PI/8) : 12-3*phase;
    // Gather the trailing foot first. Keep the forward sole planted until
    // the weight has passed onto the other foot.
    const gather = travel<0 ? smoothstep(stop,0,.62) : smoothstep(stop,.42,1);
    const stride = lerp(travel,side*4,gather);
    const walkingLift = (swing ? 5*sin((phase-8)*PI/8)*(1-gather) : 0) + 2*sin(gather*PI);
    const extend = far ? 0 : smoothstep(sit,.32,.83);
    const footX = round(lerp(spread+along*stride,ankle,extend));
    const lift = round(walkingLift + 6*sin(extend*PI));
    const footY = sole-1-lift;
    const rootX = hipX+spread, ankleY=footY-4;
    // The far knee stays tucked. Only the near leg opens out over the water.
    const dx=footX-rootX, dy=ankleY-hipY;
    const reach=Math.max(1,Math.hypot(dx,dy));
    const bend = along * Math.sqrt(Math.max(0, 12.5**2-reach*reach*.25)) *
      Math.min(1, .26+lift*.15+sit*1.4);
    const kneeX = round((rootX+footX)*.5 + bend*dy/reach);
    const kneeY = round((hipY+ankleY)*.5 - bend*dx/reach);
    const rolling = along>0 && swing && phase<12 && gather<.5;
    const bootX = footX - Number(rolling);
    sweep(rootX,hipY,kneeX,kneeY,art.thigh,far);
    sweep(kneeX,kneeY,bootX,ankleY-3,art.shin,far);
    stamp(kneeX-3,kneeY-2,art.knee,far);
    stamp(bootX-3,footY-10,art.bootTop,far);
    if (!far && dip) {
      stamp(bootX-3,footY-art.boot.length+1,gestures.dipping[dip-1]!);
    } else {
      const strike = gather<.5 && (phase===15 || phase===0);
      const boot = !along ? (turn>0 ? art.toe : art.heel) : rolling ? art.toeOff
        : strike || (extend>.32 && sit<.86) ? art.heelStrike : art.boot;
      stamp(bootX-3,footY-boot.length+1,boot,far);
    }
  }

  function staff(x:number, y:number) {
    const wickX=x+5, wickY=y-24;
    for (let dy=-19; dy<=7; dy++) {
      const dx=round(-dy/4);
      row(x+dx-1,y+dy,dy===7 ? 'knk' : dy===6 ? 'kGk' : dy%4===0 ? 'kzk' : 'kek');
    }
    stamp(wickX-3,wickY,art.torch);
    socket.set((wickX+.5)*pixel,(sole-wickY)*pixel,0);
  }

  function arm(far:boolean, turn:number, step:number, stride:number, sit:number, x:number, y:number,
    carrying:boolean, ground:number, hipY:number) {
    const side=far ? 1 : -1;
    const lead=turn<0 ? !far : far;
    const reach=turn===0 ? 1 : abs(turn)===1 ? .72 : 0;
    const swing=side*cos(step*PI/8)*stride;
    const shoulderX=x+(turn===0 ? side*2 : side*Math.sign(turn)*(abs(turn)===1 ? 5 : 8));
    const shoulderY=y+21;
    const outer=turn===0 ? 0 : side*Math.sign(turn)*2;
    let handX=shoulderX+outer+round((2+10*swing)*reach);
    let handY=y+37-round(3*abs(swing)+Math.max(0,swing*turn));
    let elbowX=shoulderX+outer+round((4*swing-2)*reach);
    let elbowY=y+29-round(2*abs(swing));
    if (lead && carrying) {
      handX=x+16+round(sit*2);
      handY=y+26+round(swing-sit*3);
      elbowX=x+9;
      elbowY=y+30-round(sit*4);
    } else {
      const reachBack=smoothstep(sit,.08,.61);
      if (far) {
        // The free hand folds over the raised knee while the other arm bears weight.
        handX=round(lerp(handX,10,reachBack));
        handY=round(lerp(handY,hipY-6,reachBack));
        elbowX=round(lerp(elbowX,6,reachBack));
        elbowY=round(lerp(elbowY,hipY-9,reachBack));
      } else {
        const plant=smoothstep(sit,.41,.63);
        handX=round(lerp(handX,palmX,reachBack));
        handY=round(lerp(handY-3*sin(reachBack*PI),sole-3-ground,plant));
        elbowX=round(lerp(elbowX,palmX+3,reachBack));
        elbowY=round(lerp(elbowY,(shoulderY+handY)*.5-2,reachBack));
      }
    }
    const length=Math.max(1,Math.hypot(handX-elbowX,handY-elbowY));
    const wristX=handX-round(3*(handX-elbowX)/length);
    const wristY=handY-round(3*(handY-elbowY)/length);
    const shadow=far && abs(turn)!==2;
    sweep(shoulderX,shoulderY,elbowX,elbowY,art.sleeve,shadow);
    sweep(elbowX,elbowY,wristX,wristY,art.forearm,shadow);
    stamp(wristX-2,wristY-2,art.cuff,shadow);
    if (lead && carrying) {
      staff(handX,handY);
      stamp(handX-2,handY-2,art.grasp);
    } else {
      if (lead) socket.set((handX+.5)*pixel,(sole-handY-.5)*pixel,0);
      if (!far && sit>=.52) stamp(handX-5,handY-2,gestures.palm);
      else if (sit>.55) stamp(handX-2,handY-2,art.resting,shadow);
      else stamp(handX-2,handY-2,art.fingers,shadow);
    }
  }

  function draw(turn:number, step:number, stop:number, sit:number, carrying:boolean, wave:number,
    breath:number, blink:boolean, gaze:number, settle:number, hipGround:number, handGround:number, dip:number) {
    rgba.fill(0);
    const back=turn<0, stride=1-stop, catchWeight=sin(stop*PI);
    const drop=round(1.25*sin(step*PI/4)*stride+2*catchWeight);
    const down=smoothstep(sit,.06,.74), fold=sin(down*PI);
    const attention=down*smoothstep(gaze,.18,1);
    const hipX=-round(down*4+fold*3);
    const hipY=33+round((22-hipGround)*down)+drop;
    const shoulderX=round((abs(turn)<2 ? stride+3*catchWeight : 0)+fold*4+down-4*attention);
    const top=hipY-33+breath+round(3*fold+down*(1+2*sin(settle*PI))-3*attention);
    const headX=shoulderX+(abs(turn)===2 ? 0 : 1)+round(fold*2+3*(down-attention));
    const headY=top+round(down*(1-2*smoothstep(gaze,0,.64)));
    const scarfX=shoulderX-5;
    // The long end keeps falling after the pelvis lands, then trails the lift.
    const lag=-4*catchWeight-8*fold-4*down*(1-settle)+2*sin(attention*PI);
    const coat=abs(turn)===2 ? back ? art.backCoat : art.frontCoat : art.sideCoat;
    if (!back) scarf(scarfX,top+14,wave,stride,down,turn,lag);
    leg(true,turn,step,stop,sit,hipX,hipY,0);
    if (sit<.38) leg(false,turn,step,stop,sit,hipX,hipY,dip);
    arm(true,turn,step,stride,sit,shoulderX,top,carrying,handGround,hipY);
    if (turn===0 || turn===1) stamp(shoulderX-15+round(2*attention),top+18,art.pack);
    // The hem gathers on the bank while the shoulders move over the fixed hip.
    for (let i=0; i<coat.length; i++) {
      const y=top+18+i;
      if (y>=sole-hipGround) break;
      const t=Math.min(1,i/15);
      const x=round(lerp(shoulderX,hipX,t));
      row(x-(abs(turn)===2 ? 8 : 7),y,coat[i]!);
    }
    if (back) stamp(shoulderX-(turn===-1 ? 12 : 8),top+18,art.rucksack);
    if (sit>=.38) leg(false,turn,step,stop,sit,hipX,hipY,dip);
    arm(false,turn,step,stride,sit,shoulderX,top,carrying,handGround,hipY);
    if (back) scarf(scarfX,top+14,wave,stride,down,turn,lag);
    const bowed=turn===0 && gaze<.25 && (sit>=.18 || catchWeight>.5);
    const away=turn===0 && gaze>=.5 && down>.5;
    if (bowed) {
      stamp(headX-8,headY,gestures.bowed);
      if (blink) stamp(headX+3,headY+10,gestures.bowedLids);
    } else if (away) {
      stamp(headX-8,headY,gaze>=.75 ? gestures.listening : art.heads[1]!);
    } else {
      stamp(headX-8,headY,art.heads[turn+2]!);
      if (blink && !back) stamp(headX+art.lidX[turn+2]!,headY+9,art.lids[turn+2]!);
    }
    stamp(shoulderX-8,top+14,back || away ? art.nape : art.collar);
    if (turn!==2) stamp(scarfX-3,top+15,art.knot);
    map.needsUpdate=true;
  }

  let previous=-1, lastWalk=-Infinity;
  return {
    tip,
    pose(foot:Vector3, yaw:number, elevation:number, facing:number, stride:number,
      moving:boolean, sit:number, carrying:boolean, time:number, gaze=0, settle=0) {
      const octant=round(facing*4/PI)&7;
      const sign=octant>=3 && octant<=5 ? -1 : 1;
      // Floor the descent so a frame immediately before .90 stays dry.
      const seat=Math.floor(sit*100);
      const turn=round(turns[octant]! * Math.max(0,1-seat/22));
      if (moving && seat===0) lastWalk=time;
      else if (seat>0 || time<lastWalk) lastWalk=-Infinity;
      const stop=Math.min(8,Math.floor((time-lastWalk)*24));
      const step=stop<8 ? round(stride*8/PI)&15 : -1;
      const look=round(gaze*16), land=seat>=90 ? round(settle*16) : 0;
      let hipGround=0, handGround=0, dip=0;
      if (seat>0) {
        // Sample support heights on the same horizontal axis as the billboard.
        const dx=sign*cos(yaw), dz=-sign*sin(yaw);
        hipGround=clamp(round((site.height(foot.x-4*pixel*dx,foot.z-4*pixel*dz)-foot.y)/pixel),-2,4);
        handGround=clamp(round((site.height(foot.x+palmX*pixel*dx,foot.z+palmX*pixel*dz)-foot.y)/pixel),0,10);
        if (seat>=90 && foot.y>=0 && foot.y<below*pixel && site.shore(foot.x+toeReach*dx,foot.z+toeReach*dz)<0) {
          dip=Math.min(below,1+Math.floor(foot.y/pixel)+Number(land>=7));
        }
      }
      const wave=Math.floor(time*9)%16;
      const breath=step<0 && sin(time*2.12)>.38 ? -1 : 0;
      const blink=time%3.87>3.73;
      const pose=((((turn+2)*17+step+1)*9+stop)*101+seat)*17+look;
      const ground=(((pose*17+land)*7+hipGround+2)*11+handGround)*4+dip;
      const key=(ground*16+wave)*8+Number(carrying)*4+Number(blink)*2-breath;
      if (key!==previous) {
        draw(turn,step,stop/8,seat/100,carrying,wave*PI/8,breath,blink,look/16,land/16,hipGround,handGround,dip);
        previous=key;
      }
      actor.position.copy(foot);
      // Partial pitch keeps the face readable from above. Compensate on local
      // Y so the crown still stands 1.32 m above the planted sole in world Y.
      const pitch=-elevation*.4;
      actor.rotation.set(pitch,yaw,0,'YXZ');
      actor.scale.set(sign,1/cos(pitch),1);
      tip.copy(socket).multiply(actor.scale).applyQuaternion(actor.quaternion).add(foot);
    },
  };
}
