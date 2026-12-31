import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector2 } from 'three';
import type { PixelRiverFlow } from '../riverFlow';
import type { PixelWorld } from '../world';

/** Horizontal axle along Z. The submerged paddles travel toward +X. */
export interface PixelWheelOptions {
  x: number;
  y: number;
  z: number;
  level: number;
  radius: number;
  vanes: number;
  /** Positive angular speed in radians per second. */
  speed: number;
  paddleWidth: number;
  paddleDepth: number;
  paddleThickness: number;
  flow?: PixelRiverFlow;
}

/** One depth-tested batch for the waterline, wake and drips. Add mesh to the
 * scene and assign draw(time)'s angle to the wheel's rotation.z each frame. */
export function createPixelWheelSpray(world: PixelWorld, options: PixelWheelOptions) {
  const {x:wheelX,y,z:wheelZ,level,radius,vanes,speed,paddleWidth,paddleDepth,paddleThickness,flow} = options;
  const wheelY = y-level;
  if (![wheelX,y,wheelZ,level,radius,speed,paddleWidth,paddleDepth,paddleThickness].every(Number.isFinite) ||
      !(wheelY>0 && wheelY<radius && speed>0 && paddleWidth>0 && paddleDepth>0 && paddleThickness>0) ||
      !Number.isSafeInteger(vanes) || vanes<1) throw new RangeError('Expected a partially submerged wheel with positive paddle dimensions and speed');
  const step = 2*Math.PI/vanes, entry = Math.acos(wheelY/radius);
  const period = step/speed, half = paddleWidth/2;
  const reach = Math.sqrt(radius*radius-wheelY*wheelY), trail = 2*reach+.92;
  // Include the leading and trailing corners when the blade grazes the water.
  const contactAngle = Math.min(Math.PI/2,Math.acos(wheelY/Math.hypot(radius,paddleThickness*.5))+Math.atan2(paddleThickness*.5,radius));
  const maxBlades = Math.ceil(2*contactAngle/step);
  const geometry = new BufferGeometry();
  // Six lip sections, two side creases and their tips per wet blade. Add
  // drifting foam on either side of the race and the departing blade's drips.
  const sections = 6, flecks = 24, drips = 8;
  const vertices = (maxBlades*(2*sections+6)+2*flecks+2*drips)*6;
  const current = new Vector2(radius*speed,0);
  flow?.velocity(wheelX,wheelZ+half,current);
  const driftSpeed = Math.max(0,current.x);
  const slope = driftSpeed>0 ? current.y/driftSpeed : 0;
  const data = new Float32Array(vertices*3);
  const tones = new Uint8Array(vertices);
  const points = new BufferAttribute(data,3).setUsage(DynamicDrawUsage);
  const colors = new BufferAttribute(tones,1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position',points);
  geometry.setAttribute('tone',colors);
  const paint = world.paint({doubleSided:true});
  paint.vertexShader = `in float tone;
    out float tint;
    void main(){tint=tone;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
  paint.fragmentShader = `in float tint;
    uniform bool solarPass;
    layout(location=0) out vec4 base;
    layout(location=1) out vec4 directions;
    layout(location=2) out float category;
    void main(){
      if(solarPass) discard;
      vec3 c = tint<.5 ? vec3(.10,.47,.61) : tint<1.5 ? vec3(.31,.72,.81) : tint<2.5 ? vec3(.65,.9,.92) : vec3(.94,1.,.96);
      base=vec4(c,0.);directions=vec4(.5,1.,.5,0.);category=9./255.;
    }`;
  const mesh = new Mesh(geometry,paint);
  mesh.frustumCulled = false;
  let cursor = 0;
  function vertex(x:number,y:number,z:number,tone:number) {
    points.setXYZ(cursor,x,y+level,z);
    tones[cursor++] = tone;
  }
  function strip(x:number,y:number,z:number,dx:number,dy:number,dz:number,
    u:number,w:number,end:number,base:number,tip:number) {
    vertex(x-u,y,z-w,base);
    vertex(x+u,y,z+w,base);
    vertex(x+dx+u*end,y+dy,z+dz+w*end,tip);
    vertex(x+dx+u*end,y+dy,z+dz+w*end,tip);
    vertex(x+dx-u*end,y+dy,z+dz-w*end,tip);
    vertex(x-u,y,z-w,base);
  }
  function draw(time: number) {
    cursor = 0;
    // Work relative to the water level. Angle zero points straight down.
    // More than one board displaces water at once, even between entries.
    const turn = time*speed-entry;
    if (!mesh.visible) return turn-Math.PI/2;
    const first = turn-Math.floor((turn+contactAngle)/step)*step;
    for (let a=first; a<contactAngle; a+=step) {
      const c = Math.cos(a), s = Math.sin(a);
      const wet = Math.min(paddleDepth,radius*c-wheelY+Math.abs(s)*paddleThickness*.5);
      if (wet<=0) continue;
      const x = wheelX+wheelY*s/c;
      const ramp = Math.min(1,wet/.112);
      // Water banks against the upstream face and parts around both ends.
      // The falling blade presses a taller lip than the rising one.
      const height = (.038+.105*Math.max(0,-s))*ramp;
      const face = x-paddleThickness*.5/c;
      for (let j=0;j<sections;j++) {
        const z = wheelZ+((j+.5)/sections-.5)*paddleWidth;
        const fold = Math.sin(j*2.9+time*7+x);
        const h = height*(1+.24*fold);
        const w = half/sections;
        strip(face-.134*ramp,.003,z,.116*ramp,h,0,0,w,.97,0,1);
        strip(face-.018*ramp,.003+h,z,.046*ramp,-h*.27,0,0,w,.64,1,fold>.46 ? 3 : 2);
      }
      for (let side=-1;side<=1;side+=2) {
        const z = wheelZ+side*half;
        const swell = Math.sin(9*x-5*time+side);
        const h = (.038+.115*Math.max(0,-s)+.012*swell)*ramp;
        const bend = (.118+.055*Math.max(0,-s)+.018*swell)*side;
        const span = (.22+.04*swell)*ramp;
        strip(face-.11,.005,z,.115,h,bend,0,side*.064*ramp,.82,0,2);
        strip(face+.005,.005+h,z+bend,span*.37,-h*.36,side*.064,0,side*.052*ramp,.68,3,2);
        strip(face+.005+span*.37,.005+h*.64,z+bend+side*.064,span,-h*.64,side*.025,0,side*.035*ramp,.11,2,1);
      }
    }
    // Foam is shed continuously and carried downstream. Independent lengths
    // and lane offsets break up the trails without any radial expansion.
    for (let side=-1;side<=1;side+=2) {
      for (let i=0;i<flecks;i++) {
        const seed = i*2.39996+side;
        const travel = time*(.94+.11*Math.sin(seed))*driftSpeed/trail+i*.618034;
        const f = travel-Math.floor(travel);
        const x = wheelX-reach+trail*f;
        const tail = Math.max(0,x-wheelX-reach);
        const drift = .048*Math.sin(6*x-time*4+seed);
        const z = wheelZ+side*(half+.144+.089*Math.cos(2.8*seed)+drift+.092*tail)+slope*tail;
        const strength = Math.min(1,f*10,(1-f)*4)*(.74+.26*Math.sin(4.1*time+seed));
        const width = (.021+.022*(.5+.5*Math.cos(seed)))*strength;
        const length = (.069+.129*(.5+.5*Math.sin(seed*4)))*strength;
        strip(x,.008,z,length,.002,drift*.68,0,width,.22,i%4 ? 2 : 3,1);
      }
    }
    // Water leaves the exposed board with its tangential velocity, then falls.
    // Keep the previous board's last drops alive through a change of vane.
    const exit = time-2*entry/speed;
    for (let j=0;j<drips;j++) {
      const release = .05+.062*j;
      const fall = exit-release-period*Math.floor((exit-release)/period);
      const a = entry+speed*release, s = Math.sin(a), c = Math.cos(a);
      const y = wheelY-radius*c+radius*speed*s*fall-4.905*fall*fall;
      if (y<=0) continue;
      const x = wheelX+radius*(s+speed*c*fall);
      const z = wheelZ+half*.98*Math.sin(j*3.73);
      const down = 9.81*fall-radius*speed*s;
      const length = Math.min(y,.016+.023*Math.max(0,down));
      const dx = radius*speed*c*.022;
      const w = j%3 ? .011 : .017;
      strip(x,y,z,dx,-length,0,w,0,.65,1,3);
      strip(x,y,z,dx,-length,0,0,w,.65,1,3);
    }
    geometry.setDrawRange(0,cursor);
    points.clearUpdateRanges(); colors.clearUpdateRanges();
    points.addUpdateRange(0,cursor*3); colors.addUpdateRange(0,cursor);
    points.needsUpdate = colors.needsUpdate = true;
    return turn-Math.PI/2;
  }
  return {mesh,draw,entry,period};
}
