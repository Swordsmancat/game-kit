import { setLight } from '../../route';
import { SWING_SECONDS } from '../../../../packages/plugin-pixel-world/example/ranger';
import { glade } from './glade';

export const fps = 24;
export const frames = 6*fps;
export const cues = [
  {frame:0,name:'亮径'}, {frame:28,name:'入荫'}, {frame:46,name:'穿枝'},
  {frame:72,name:'绕拱'}, {frame:98,name:'灯后挥剑'}, {frame:143,name:'回望'},
];

interface Lens { night: boolean; clear: boolean; turn: number; zoom: number }
interface Shot extends Lens { frame: number }
interface Free extends Lens { dt: number; x: number; z: number; strike: boolean }

function ease(t: number) { return t<=0?0:t>=1?1:t*t*(3-2*t); }

export function openWoods(host: HTMLElement) {
  const {world, grove, pass, walkable, dispose} = glade(host);
  const {ranger,terrain} = grove;
  const actor = ranger.root, point = actor.position, view = world.view;
  let time = 0, age = -1, yaw = 0, elevation = .58, ppm = 22, lead = 1.1, rise = 1.45, moving = false;

  function render(lens: Lens) {
    point.y = terrain.heightAt(point.x,point.z)!;
    view.x = point.x;
    view.y = point.y + rise;
    view.z = point.z - lead;
    view.yaw = yaw + lens.turn;
    view.elevation = elevation;
    view.pixelsPerMetre = ppm * (lens.zoom ?? 1);
    setLight(world, lens.night);
    ranger.update(time, moving, age);
    pass(lens.clear);
    grove.draw(time);
  }
  function draw(shot: Shot) {
    const f = shot.frame;
    time = f / fps;
    age = (f-92)/fps;
    moving = f>2 && f<91;
    const advance = Math.max(0,Math.min(1,(f-2)/68));
    const bend = ease((f-63)/27);
    const orbit = ease((f-10)/36);
    const around = ease((f-47)/33);
    const wide = ease((f-106)/37);
    const z = 4.13-6.94*advance;
    point.z = z + 1.59*ease((f-69)/22);
    const sidestep = ease((f-17)/16) - ease((f-37)/21);
    point.x = -1.3 + 1.85*Math.sin((z+2)*.39) + 2.03*bend - .67*sidestep;
    const face = -Math.PI + Math.atan(.7215*Math.cos((z+2)*.39)) + .38*Math.sin(Math.PI*sidestep)*(f<37 ? 1 : -1);
    actor.rotation.y = face - 2.36*ease((f-61)/12) - 1.08*ease((f-73)/18);
    yaw = -.55 - .48*orbit + 1.4*around - .24*ease((f-80)/14) + .56*wide;
    elevation = .88 - .32*orbit - .12*around + .19*wide;
    ppm = 22 + 5*orbit + 2*around - 11*wide;
    lead = 1.42 - .34*orbit - .53*around + .7*wide;
    rise = 1.48 + .32*around - .15*wide;
    render(shot);
  }
  function free(input: Free) {
    const {x,z,strike} = input;
    const dt = Math.min(.09,input.dt);
    if (dt>0 || strike) {
      time += dt;
      if (age>=0) age += dt;
      if (age>=SWING_SECONDS || age<0) age = strike ? 0 : -1;
      const length = Math.hypot(x,z);
      moving = age<0 && length>0;
      if (moving) {
        const angle = yaw + input.turn;
        const dx = (x*Math.cos(angle)+z*Math.sin(angle))/length;
        const dz = (z*Math.cos(angle)-x*Math.sin(angle))/length;
        actor.rotation.y = Math.atan2(dx,dz);
        const step = 3.14*dt;
        if (walkable(point.x+dx*step,point.z,point.y)) point.x += dx*step;
        if (walkable(point.x,point.z+dz*step,point.y)) point.z += dz*step;
      }
      lead += (.56-lead)*Math.min(1,dt*4);
    }
    render(input);
  }
  return {draw, free, dispose, world, ranger};
}
