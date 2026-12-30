import { DataTexture, Mesh, NearestFilter, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { tags, type Site } from '../scene';
import * as art from './garb';

// Integer drawing coordinates, origin at the crown, Y down. The margin above
// the head accommodates the high passing pose. Both soles end at row 59.
const width = 80, height = 64, sole = 60, pixel = 1.32 / sole;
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
  geometry.translate(0, height * pixel / 2, 0);
  const actor = new Mesh(geometry, site.paint({map, surfaceTag:tags.person, alphaTest:.5, doubleSided:true}));
  actor.castShadow = true;
  site.scene.add(actor);
  const tip = new Vector3(), socket = new Vector3();

  function dot(x:number, y:number, key:string, far=false) {
    const rgb = art.palette[far ? shade[key] ?? key : key]!;
    const i = ((sole - 1 - y) * width + width / 2 + x) * 4;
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
  function scarf(x:number, y:number, phase:number, moving:boolean, sitting:number, turn:number) {
    const length = 28 - abs(turn)*4 + (moving ? 2 : 0) - round(sitting*3);
    for (let i=0; i<=length-6; i++) {
      const t = i/(length-6);
      const top = y + round(t*(9+sitting*3+2*sin(phase-i*.25)));
      dot(x-i,top,'d');
      dot(x-i,top+1,'v');
      dot(x-i,top+2,i===length-9 ? 'o' : 'v');
      if (i<length-7) dot(x-i,top+3,'d');
    }
    for (let i=0; i<=length; i++) {
      const t = i/length;
      const top = y + round(t*((moving ? 0 : 4)+sitting*4+3*sin(phase-i*.28)) + 1.4*sin(t*PI*2));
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
  function leg(far:boolean, turn:number, step:number, sit:number, hipX:number, hipY:number) {
    const side = far ? 1 : -1;
    const along = turn===0 ? 1 : abs(turn)===1 ? .72 : 0;
    const spread = turn===0 ? side : side*turn*2;
    const phase = (step + (far ? 8 : 0)) & 15;
    const swing = step>=0 && phase>8;
    const travel = step<0 ? side*4 : swing ? -12*cos((phase-8)*PI/8) : 12-3*phase;
    const lift = swing ? round(5*sin((phase-8)*PI/8)) : 0;
    const resting = far ? 19 : 13;
    const footX = round((spread+along*travel)*(1-sit*sit)+resting*sit*sit);
    const footY = sole-1-lift;
    const rootX = hipX+spread, ankleY=footY-4;
    // Fold the thigh toward the chest as the weight drops back. In profile the
    // far boot stays further out, opening up the gap between the two knees.
    const dx=footX-rootX, dy=ankleY-hipY;
    const reach=Math.hypot(dx,dy);
    const bend = along * Math.sqrt(Math.max(0, 12.5**2-reach*reach*.25)) *
      Math.min(1, .26+lift*.15+sit*1.4);
    const kneeX = round((rootX+footX)*.5 + bend*dy/reach);
    const kneeY = round((hipY+ankleY)*.5 - bend*dx/reach);
    const rolling = along>0 && swing && phase<12;
    const bootX = footX - Number(rolling);
    sweep(rootX,hipY,kneeX,kneeY,art.thigh,far);
    sweep(kneeX,kneeY,bootX,ankleY-3,art.shin,far);
    stamp(kneeX-3,kneeY-2,art.knee,far);
    stamp(bootX-3,footY-10,art.bootTop,far);
    const boot = !along ? (turn>0 ? art.toe : art.heel)
      : rolling ? art.toeOff : step>=0 && (phase===15 || phase===0) ? art.heelStrike : art.boot;
    stamp(bootX-3,footY-boot.length+1,boot,far);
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

  function arm(far:boolean, turn:number, step:number, sit:number, x:number, y:number, carrying:boolean) {
    const side=far ? 1 : -1;
    const lead=turn<0 ? !far : far;
    const reach=turn===0 ? 1 : abs(turn)===1 ? .72 : 0;
    const swing=step<0 ? 0 : side*cos(step*PI/8);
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
      // Lead with the wrists on the way down, then drape the hands over the knees.
      const fold=Math.min(1,sit*1.23);
      handX=round(handX*(1-fold)+(far ? 17 : 12)*fold);
      handY=round(handY-(handY-y-(far ? 24 : 22))*fold);
      elbowX=round(elbowX*(1-sit)+(far ? 9 : 4)*sit);
      elbowY=round(elbowY-(elbowY-y-(far ? 24 : 25))*sit);
    }
    const length=Math.hypot(handX-elbowX,handY-elbowY);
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
      if (sit>.7) stamp(handX-2,handY-2,art.resting,shadow);
      else stamp(handX-2,handY-2,art.fingers,shadow);
    }
  }

  function draw(turn:number, step:number, sit:number, carrying:boolean, wave:number, breath:number, blink:boolean) {
    rgba.fill(0);
    const moving=step>=0, back=turn<0;
    const drop=moving ? round(1.25*sin(step*PI/4)) : 0;
    const fold=sin(sit*PI);
    const hipX=-round(sit*4+fold*5);
    const hipY=33+round(22*sit)+drop;
    const shoulderX=round((moving && abs(turn)<2 ? 1 : 0)+fold*4+sit);
    const top=hipY-33+breath;
    const headX=shoulderX+(abs(turn)===2 ? 0 : 1)+round(fold*2);
    const scarfX=shoulderX-5;
    const side=turn===0;
    const coat=abs(turn)===2 ? back ? art.backCoat : art.frontCoat : art.sideCoat;
    if (!back) scarf(scarfX,top+14,wave,moving,sit,turn);
    leg(true,turn,step,sit,hipX,hipY);
    if (sit<.52) leg(false,turn,step,sit,hipX,hipY);
    arm(true,turn,step,sit,shoulderX,top,carrying);
    if (side || turn===1) stamp(shoulderX-15,top+18,art.pack);
    // Shift each row from the shoulder to the hip. The hem gathers on the
    // ground during the last part of the descent instead of extending below it.
    for (let i=0; i<coat.length; i++) {
      const y=top+18+i;
      if (y>=sole) break;
      const t=Math.min(1,i/15);
      const x=round(shoulderX*(1-t)+hipX*t);
      row(x-(abs(turn)===2 ? 8 : 7),y,coat[i]!);
    }
    if (back) stamp(shoulderX-(turn===-1 ? 12 : 8),top+18,art.rucksack);
    if (sit>=.52) leg(false,turn,step,sit,hipX,hipY);
    arm(false,turn,step,sit,shoulderX,top,carrying);
    if (back) scarf(scarfX,top+14,wave,moving,sit,turn);
    stamp(headX-8,top,art.heads[turn+2]!);
    if (blink && !back) stamp(headX+art.lidX[turn+2]!,top+9,art.lids[turn+2]!);
    stamp(shoulderX-8,top+14,back ? art.nape : art.collar);
    if (turn!==2) stamp(scarfX-3,top+15,art.knot);
    map.needsUpdate=true;
  }

  let previous=-1;
  return {
    tip,
    pose(foot:Vector3, yaw:number, elevation:number, facing:number, stride:number,
      moving:boolean, sit:number, carrying:boolean, time:number) {
      const octant=round(facing*4/PI)&7;
      const seat=round(sit*22);
      const turn=round(turns[octant]! * Math.max(0,1-seat/6));
      const step=moving && seat===0 ? round(stride*8/PI)&15 : -1;
      const wave=Math.floor(time*9)%16;
      const breath=step<0 && sin(time*2.12)>.38 ? -1 : 0;
      const blink=time%3.87>3.73;
      const key=((((turn+2)*17+step+1)*23+seat)*16+wave)*8
        +Number(carrying)*4+Number(blink)*2-breath;
      if (key!==previous) {
        draw(turn,step,seat/22,carrying,wave*PI/8,breath,blink);
        previous=key;
      }
      actor.position.copy(foot);
      // Partial pitch keeps the face readable from above. Compensate on local
      // Y so the crown still stands 1.32 m above the planted sole in world Y.
      const pitch=-elevation*.4;
      actor.rotation.set(pitch,yaw,0,'YXZ');
      actor.scale.set(octant>=3 && octant<=5 ? -1 : 1,1/cos(pitch),1);
      tip.copy(socket).multiply(actor.scale).applyQuaternion(actor.quaternion).add(foot);
    },
  };
}
