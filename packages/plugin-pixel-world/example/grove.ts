import { DodecahedronGeometry, InstancedMesh, Matrix4 } from 'three';
import type { PixelLight, PixelWorld } from '@game-kit/plugin-pixel-world';
import { createValley } from './valley';
import { createRanger } from './ranger';

export const groveView = { x: 0, y: 1.45, z: 0, yaw: .47, elevation: .56, pixelsPerMetre: 20 };

/** The interactive example and the look editor share the same set, actor and moving lights. */
export function createGrove(world: PixelWorld) {
  const { terrain, lamps, dial, sculpt } = createValley(world);
  const ranger = createRanger(world.paint);
  world.scene.add(ranger.root);
  const fireflies = new InstancedMesh(new DodecahedronGeometry(.052), world.paint({color:0xffec80, emissive:1}), 7);
  fireflies.frustumCulled = false;
  world.scene.add(fireflies);
  const motes: PixelLight[] = Array.from({length:fireflies.count}, () => ({x:0,y:0,z:0,color:0xffcc39,radius:1.75,intensity:1.1,halo:.53}));
  const lights = [...lamps, ranger.lantern, ...motes];
  const move = new Matrix4();
  function home() {
    Object.assign(world.view, groveView);
    ranger.root.position.set(.42,0,2.15);
    ranger.root.rotation.y = .12;
  }
  function draw(time: number, lit = true) {
    world.lighting.lights = lit ? lights : [];
    dial.rotation.z = Math.floor(time*12)*.012;
    fireflies.visible = lit;
    if (lit) {
      for (let i=0; i<motes.length; i++) {
        const m=motes[i]!, t=time*.57+i*2.4;
        m.x=4.7*Math.cos(i*1.9)+.72*Math.sin(t);
        m.z=3.4+.94*Math.sin(1.1*i)+1.68*Math.cos(t*.73);
        m.y=1.2+.52*Math.sin(t*2.24);
        m.intensity=(.82+.25*Math.sin(t*4))*(1.4-.8*world.lighting.daylight);
        fireflies.setMatrixAt(i,move.makeTranslation(m.x,m.y,m.z));
      }
      fireflies.instanceMatrix.needsUpdate = true;
    }
    world.render(time);
  }
  home();
  return { terrain, ranger, sculpt, home, draw };
}
