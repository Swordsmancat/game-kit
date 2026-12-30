import { DodecahedronGeometry, InstancedMesh, Matrix4 } from 'three';
import { createPixelLocalLights, createPixelWorld, woodlandTag, type PixelLight, type PixelLightFixture, type PixelWorld, type PixelWorldOptions } from '@game-kit/plugin-pixel-world';
import { createValley, type ValleyPlanting } from './valley';
import { createRanger } from './ranger';

export const groveView = { x: 0, y: 1.45, z: 0, yaw: .47, elevation: .56, pixelsPerMetre: 20 };

export type GroveStyle = 'classic' | 'woodland';

export function groveWorldOptions(host: HTMLElement, style: GroveStyle, brassHighlight = 1, variant?: 'ember'): PixelWorldOptions {
  return { host, view: groveView, woodland: style === 'woodland' ? { brassHighlight, style:variant } : undefined };
}

/** Standalone editor entry. The interactive host uses the same options via the service plugin. */
export function createGroveWorld(host: HTMLElement, style: GroveStyle = 'classic', brassHighlight = 1, editableLights = false, variant?: 'ember') {
  const world = createPixelWorld(groveWorldOptions(host, style, brassHighlight, variant));
  try {
    return { world, grove: createGrove(world, undefined, editableLights) };
  } catch (error) {
    world.dispose();
    throw error;
  }
}

/** Scenes finish placing their own lamps before binding the local controls. */
export function createGroveSet(world: PixelWorld, planting?: ValleyPlanting, fixtures?: PixelLightFixture[]) {
  const valley = createValley(world, planting, fixtures);
  const ranger = createRanger(world.paint, !!fixtures, world.woodland ? woodlandTag.actor : undefined);
  if (ranger.emitter) fixtures!.push({ id:'ranger', light:ranger.lantern, emitters:[ranger.emitter] });
  world.scene.add(ranger.root);
  return { valley, ranger };
}

/** The interactive example and the look editor share the same set, actor and moving lights. */
export function createGrove(world: PixelWorld, planting?: ValleyPlanting, editableLights = false) {
  const fixtures: PixelLightFixture[] | undefined = editableLights ? [] : undefined;
  const { valley, ranger } = createGroveSet(world, planting, fixtures);
  const { terrain, lamps, dial, sculpt, trees, setWideRing } = valley;
  const locals = fixtures && createPixelLocalLights(world, fixtures);
  const fireflies = new InstancedMesh(new DodecahedronGeometry(.052), world.paint({color:0xffec80, emissive:1}), 7);
  fireflies.frustumCulled = false;
  world.scene.add(fireflies);
  const motes: PixelLight[] = Array.from({length:fireflies.count}, () => ({x:0,y:0,z:0,color:0xffcc39,radius:1.75,intensity:1.1,halo:.53}));
  const lights = [...lamps, ranger.lantern, ...motes];
  const unlit: PixelLight[] = [];
  const move = new Matrix4();
  function home() {
    Object.assign(world.view, groveView);
    ranger.root.position.set(.42,0,2.15);
    ranger.root.rotation.y = .12;
  }
  function draw(time: number, lit = true) {
    world.lighting.lights = lit ? lights : unlit;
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
  return { terrain, ranger, sculpt, home, draw, trees, setWideRing, fixtures, locals };
}
