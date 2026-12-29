import { Box3, Color, DataTexture, Mesh, PlaneGeometry, Scene, Vector3, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import {
  createPixelLocalLights, createPixelPond, createPixelTerrain, type PixelLighting, type PixelPondSettings,
} from '@game-kit/plugin-pixel-world';
import { pixelPainter } from '../packages/plugin-pixel-world/src/material';

const night: PixelPondSettings = {enabled:true,weather:'night',wetness:1,reflection:1,rain:1};

function pondScene() {
  const scene = new Scene(), materials = new Set<ShaderMaterial>();
  const paint = pixelPainter({value:0},{value:1},{value:false},materials,true);
  const lamp = {x:.8,y:1,z:.6,color:0xff8040,intensity:2,radius:3};
  const hand = {...lamp,color:0xffffff}, firefly = {...lamp,color:0x00ff00};
  const lighting: PixelLighting = {
    sun:new Vector3(0,1,0), daylight:.1, bands:5, ink:1, rays:.2, mistFloor:0, mistCeiling:6, wind:1,
    lights:[hand,firefly,lamp], grade:{sun:new Color(),sky:new Color(),lamp:new Color(1,.5,.75),exposure:1,saturation:1},
  };
  const world = {scene,paint,lighting};
  const locals = createPixelLocalLights(world,[{id:'hand',light:hand},{id:'lamp',light:lamp}]);
  const terrain = createPixelTerrain({columns:3,rows:3,cellSize:1,heights:[1,-1,-1,1,-1,-1,1,-1,-1]},paint);
  const original = paint({water:true,ink:.35});
  const stone = paint({surfaceTag:'attribute',ink:.81}), dry = stone.uniforms;
  const surface = new Mesh(new PlaneGeometry(2,2).rotateX(-Math.PI/2),original);
  const other = new Mesh(surface.geometry,original);
  surface.position.set(1,0,1);
  scene.add(surface,other);
  const crown = new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),paint({}));
  crown.position.set(1,5,1);
  const bounds = new Box3(new Vector3(0,-2,0),new Vector3(2,9,2));
  const pond = createPixelPond(world,{
    terrain,surface,stone,stoneTag:1,crown,bounds,blockers:[],lights:[lamp,hand,lamp],
  });
  pond.apply(night);
  const uniforms = surface.material.uniforms;
  const map = uniforms.pondMap!.value as DataTexture;
  const rain = scene.children.find(child=>child!==surface && child!==other)!;
  return {pond,locals,lighting,hand,lamp,other,original,stone,dry,terrain,surface,crown,map,rain,uniforms,materials};
}

describe('Pixel World pond', () => {
  it('combines coincident fixtures only once apiece and follows a moving, filtered hand through a list reorder', () => {
    const {pond,locals,lighting,hand,lamp,uniforms} = pondScene();
    const positions = uniforms.sourcePos!.value as Vector3[], colors = uniforms.sourceRGB!.value as Color[];
    pond.update();
    expect(uniforms.sourceCount!.value).toBe(2);
    expect(positions[0]).toEqual(positions[1]);
    expect(colors[0]!.g).toBeCloseTo(128/255);
    expect(colors[1]!.g).toBeCloseTo(1);
    locals.apply([{id:'hand',power:false,intensity:1,tint:'#ffffff'}]);
    pond.update();
    expect(uniforms.sourceCount!.value).toBe(1);
    expect(colors[0]!.b).toBeCloseTo(1.5*64/255);
    locals.apply([{id:'hand',power:true,intensity:.5,tint:'#4080ff'}]);
    hand.z = 1.8;
    hand.intensity = 1.5;
    lighting.lights = [lamp,hand];
    pond.update();
    expect(uniforms.sourceCount!.value).toBe(2);
    expect(positions[1]!.z).toBe(1.8);
    expect(colors[1]!.r).toBeCloseTo(.75*64/255);
    expect(colors[1]!.b).toBeCloseTo(.75*.75);
    lighting.lights = [hand];
    pond.update();
    expect(uniforms.sourceCount!.value).toBe(1);
    expect(positions[0]!.z).toBe(1.8);
    expect(colors[0]!.b).toBeCloseTo(.75*.75);
  });

  it('stops falling drops and rings after rain, retains wet-stone lights independently, then dries in sunlight', () => {
    const {pond,uniforms,rain,map,lamp,lighting} = pondScene();
    const version = map.version;
    expect(rain.visible).toBe(true);
    pond.apply({...night,weather:'after',reflection:0});
    pond.update();
    expect(rain.visible).toBe(false);
    expect(uniforms.pondRain!.value).toBe(0);
    expect(uniforms.pondWet!.value).toBe(1);
    expect(uniforms.sourceCount!.value).toBe(2);
    pond.apply({...night,weather:'sun',reflection:0});
    pond.update();
    expect(uniforms.pondWet!.value).toBe(0);
    expect(uniforms.sourceCount!.value).toBe(0);
    expect(rain.visible).toBe(false);
    pond.apply({...night,weather:'rain',rain:0});
    expect(rain.visible).toBe(false);
    pond.apply({...night,weather:'rain'});
    expect(rain.visible).toBe(true);
    expect(map.version).toBe(version);
    expect(lamp.intensity).toBe(2);
    expect(lighting.daylight).toBe(.1);
  });

  it('rebuilds the shoreline and translated crown after terrain and water-level changes', () => {
    const {pond,map,crown,surface,terrain} = pondScene();
    const {width,height} = map.image;
    const data = map.image.data as Float32Array;
    const center = (Math.floor(height/2)*width+Math.floor(width/2))*4;
    expect(data[center]).toBeGreaterThan(.4);
    expect(data[center]).toBeLessThan(.7);
    expect(data[center+1]).toBe(-1);
    expect(data[center+2]).toBeCloseTo(5);
    crown.position.x += 2;
    terrain.setHeight(1,1,1);
    terrain.rebuild();
    pond.rebuild();
    expect(data[center]).toBe(0);
    expect(data[center+1]).toBe(1);
    expect(data[center+2]).toBeLessThan(0);
    surface.position.y = 1.2;
    pond.rebuild();
    expect(data[center]).toBeGreaterThan(2);
  });

  it('isolates shared water paint, restores the old look without rebinding and frees owned resources once', () => {
    const {pond,rain,map,surface,original,other,stone,dry,materials} = pondScene();
    const water = surface.material;
    let disposed = 0;
    map.addEventListener('dispose',()=>{ disposed++; });
    expect(other.material).toBe(original);
    expect(other.material).not.toBe(water);
    expect(() => pond.apply({...night,enabled:false,rain:NaN})).toThrow();
    expect(rain.visible).toBe(true);
    pond.apply({...night,enabled:false});
    expect(surface.material).toBe(original);
    expect(rain.visible).toBe(false);
    expect(stone.uniforms.pondEnabled!.value).toBe(false);
    pond.apply(night);
    expect(surface.material).toBe(water);
    expect(rain.visible).toBe(true);
    pond.dispose();
    expect(surface.material).toBe(original);
    expect(stone.uniforms).toBe(dry);
    expect(rain.parent).toBeNull();
    expect(materials.has(water)).toBe(false);
    expect(materials.has(stone)).toBe(true);
    original.dispose();
    expect(disposed).toBe(1);
  });
});
