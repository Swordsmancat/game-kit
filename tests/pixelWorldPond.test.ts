import { Box3, Color, DataTexture, Group, Mesh, PlaneGeometry, Scene, Vector3, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import {
  createPixelLocalLights, createPixelPond, createPixelTerrain, PIXEL_POND_CONTACT_LIMIT,
  type PixelLighting, type PixelPondContact, type PixelPondSettings, type PixelPondShoreProfile, type PixelRiverFlow,
} from '@game-kit/plugin-pixel-world';
import { createPondWalk } from '../packages/plugin-pixel-world/example/wade';
import { pixelPainter } from '../packages/plugin-pixel-world/src/material';

const night: PixelPondSettings = {enabled:true,weather:'night',wetness:1,reflection:1,rain:1};

function pondScene(ripples?: boolean, bank = false, flow?: PixelRiverFlow, shoreProfile?: PixelPondShoreProfile) {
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
  const terrain = createPixelTerrain(bank
    ? {columns:3,rows:4,cellSize:3,originX:3,originZ:-2.32,heights:[0,0,0,0,-1,-1,0,-1,-1,0,0,0]}
    : {columns:3,rows:3,cellSize:1,heights:[1,-1,-1,1,-1,-1,1,-1,-1]},paint);
  const original = paint({water:true,ink:.35});
  const stone = paint({surfaceTag:'attribute',ink:.81}), dry = stone.uniforms;
  const surface = new Mesh(new PlaneGeometry(2,2).rotateX(-Math.PI/2),original);
  const other = new Mesh(surface.geometry,original);
  surface.position.set(1,0,1);
  scene.add(surface,other);
  const crown = new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),paint({}));
  crown.position.set(1,5,1);
  const bounds = new Box3(new Vector3(0,-2,0),new Vector3(2,9,2));
  if (bank) {
    surface.scale.set(3,1,4);
    surface.position.set(6,-.32,1.5);
    bounds.set(new Vector3(3,-2,-2.5),new Vector3(9,9,5.5));
  }
  const pond = createPixelPond(world,{
    terrain,surface,stone,stoneTag:1,crown,bounds,blockers:[],lights:[lamp,hand,lamp],ripples,flow,shoreProfile,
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

  it('accepts only actual water hits, including on a translated surface with dry banks', () => {
    const hit = {x:1,z:1,time:2,strength:.75};
    const plain = pondScene();
    expect(plain.pond.contact(hit)).toBe(false);
    expect(plain.uniforms.pondContacts).toBeUndefined();
    const {pond,surface,stone,uniforms,lighting} = pondScene(true);
    expect(stone.uniforms.pondContacts).toBeUndefined();
    expect(pond.contact({...hit,x:.43})).toBe(false);
    expect(pond.contact({...hit,strength:0})).toBe(false);
    expect(pond.contact({...hit,z:3})).toBe(false);
    expect(()=>pond.contact({...hit,strength:1.1})).toThrow(RangeError);
    expect(()=>pond.contact({...hit,time:NaN})).toThrow(RangeError);
    surface.position.x = 2.25;
    pond.rebuild();
    expect(pond.contact(hit)).toBe(false);
    hit.x = 1.5;
    expect(pond.contact(hit)).toBe(true);
    hit.x = 1.9;
    lighting.lights = [];
    pond.apply({...night,reflection:0,rain:0});
    pond.update();
    expect(uniforms.sourceCount!.value).toBe(0);
    expect(uniforms.pondContactCount!.value).toBe(1);
    expect(Array.from(uniforms.pondContacts!.value as Float32Array).slice(0,4)).toEqual([1.5,1,2,.75]);
    expect(pond.contact(hit)).toBe(true);
    pond.apply({...night,enabled:false});
    expect(pond.contact(hit)).toBe(false);
    pond.apply(night);
    expect(uniforms.pondContactCount!.value).toBe(0);
    pond.dispose();
    expect(pond.contact(hit)).toBe(false);
  });

  it('moves an offset plane in world metres, keeping rain, wet stone and immediate water hits in sync', () => {
    const {pond,surface,stone,rain,uniforms,map} = pondScene(true);
    const parent = new Group();
    parent.position.y = 2;
    parent.scale.y = 2;
    parent.add(surface);
    surface.geometry.translate(0,.25,0);
    pond.rebuild();
    const start = pond.level, version = map.version;
    const shore = {x:.25,z:1,time:0,strength:1}, deep = {...shore,x:1};
    expect(start).toBeCloseTo(2.5);
    expect(pond.contact(shore)).toBe(true);
    pond.setLevel(.5);
    expect(pond.level).toBe(.5);
    expect(new Vector3(0,.25,0).applyMatrix4(surface.matrixWorld)).toEqual(new Vector3(1,.5,1));
    expect(stone.uniforms.pondLevel!.value).toBe(.5);
    const shower = (rain as Mesh).material as ShaderMaterial;
    expect(shower.uniforms.rainRange!.value.x).toBe(.5);
    expect(pond.contact(shore)).toBe(false);
    expect(pond.contact(deep)).toBe(true);
    expect(uniforms.pondContactCount!.value).toBe(2);
    pond.setLevel(-1);
    expect(pond.contact(deep)).toBe(false);
    pond.setLevel(start);
    expect(surface.position).toEqual(new Vector3(1,0,1));
    expect(pond.contact(shore)).toBe(true);
    expect(map.version).toBe(version);
  });

  it('retains the live level while water paint is disabled and rejects invalid moves without changing it', () => {
    const {pond,surface,uniforms} = pondScene(true,false,undefined,{width:2,depth:1,scaleZ:1.5});
    pond.apply({...night,enabled:false});
    pond.setLevel(-.75);
    for (const y of [NaN,Infinity,Number.MAX_VALUE]) expect(()=>pond.setLevel(y)).toThrow(RangeError);
    pond.apply(night);
    expect(pond.level).toBe(-.75);
    expect(surface.position.y).toBe(-.75);
    expect(uniforms.pondLevel!.value).toBe(-.75);
    expect(pond.contact({x:1,z:1,time:0,strength:1})).toBe(true);
    pond.dispose();
    expect(()=>pond.setLevel(1)).toThrow();
    expect(surface.position.y).toBe(-.75);
    expect(()=>pondScene(false,false,undefined,{width:1,depth:0})).toThrow(RangeError);
    expect(()=>pondScene(false,false,undefined,{width:1,depth:1,scaleX:NaN})).toThrow(RangeError);
  });

  it('retains the newest impulses at their world positions, clearing them when the pond moves', () => {
    const {pond,surface,uniforms} = pondScene(true);
    for (let i=0;i<PIXEL_POND_CONTACT_LIMIT+2;i++) pond.contact({x:1,z:1,time:i/16,strength:1});
    const samples = uniforms.pondContacts!.value as Float32Array;
    expect(uniforms.pondContactCount!.value).toBe(PIXEL_POND_CONTACT_LIMIT);
    expect([...samples.filter((_,i)=>i%4===2)].sort((a,b)=>a-b)).toEqual(
      Array.from({length:PIXEL_POND_CONTACT_LIMIT},(_,i)=>(i+2)/16));
    surface.position.y = -1.5;
    pond.rebuild();
    expect(uniforms.pondContactCount!.value).toBe(0);
    expect(pond.contact({x:1,z:1,time:1,strength:1})).toBe(false);
  });

  it('splits upstream current around a foot, keeps dry banks still and releases the extra map', () => {
    const {pond,uniforms,crown,surface} = pondScene(true,false,{
      depth:1, velocity:(_x,_z,v)=>v.set(.8,0), obstacles:[{x:1.25,z:1,radius:.19}],
    });
    const texture = uniforms.riverMap!.value as DataTexture;
    const {width,height} = texture.image;
    const water = (x:number,z:number) => {
      const k = (Math.floor(z*height/2)*width+Math.floor(x*width/2))*4;
      const data = texture.image.data as Uint8Array;
      return {x:data[k]!-128,z:data[k+1]!-128,foam:data[k+2]!};
    };
    expect(water(.1,1).x).toBe(0);
    expect(water(.65,1).x).toBeGreaterThan(0);
    expect(water(1.25,1).x).toBe(0);
    expect(water(1.08,.84).z).toBeLessThan(0);
    expect(water(1.08,1.16).z).toBeGreaterThan(0);
    expect(water(1,1).foam).toBeGreaterThan(water(1.5,1).foam);
    expect(water(1.57,1).x).toBeLessThan(water(.93,1).x);
    expect(pond.contact({x:1,z:1,time:0,strength:.75})).toBe(true);
    crown.position.x+=1;
    pond.refreshCrown();
    expect(uniforms.pondContactCount!.value).toBe(1);
    surface.position.y=-1.1;
    pond.rebuild();
    expect(water(1.08,.84)).toEqual({x:0,z:0,foam:0});
    let frees = 0;
    texture.addEventListener('dispose',()=>frees++);
    pond.dispose();
    pond.dispose();
    expect(frees).toBe(1);
  });

  it('prepares future flood cells once and refreshes changed obstacles without losing contacts', () => {
    let calls = 0;
    const foot = {x:1.5,z:1,radius:.12};
    const {pond,map,uniforms} = pondScene(true,false,{
      depth:1,maxLevel:1.5,obstacles:[foot],velocity(_x,_z,out) { calls++; out.set(.8,0); },
    });
    const flow = uniforms.riverMap!.value as DataTexture;
    const {width,height} = flow.image, data = flow.image.data as Uint8Array;
    const transport = (x:number) => data[(Math.floor(height/2)*width+Math.floor(x*width/2))*4]!-128;
    const samples = calls, shoreVersion = map.version, flowVersion = flow.version;
    const shore = {x:.25,z:1,time:0,strength:1};
    expect(pond.contact(shore)).toBe(false);
    expect(transport(1.5)).toBe(0);
    pond.setLevel(1.25);
    expect(pond.contact(shore)).toBe(true);
    expect(transport(shore.x)).toBeGreaterThan(0);
    pond.setLevel(-.5);
    expect(pond.contact(shore)).toBe(false);
    expect(calls).toBe(samples);
    expect(flow.version).toBe(flowVersion);
    foot.x = shore.x;
    pond.refreshFlow();
    pond.setLevel(1.25);
    expect(transport(shore.x)).toBe(0);
    expect(transport(1.5)).toBeGreaterThan(0);
    expect(flow.version).toBeGreaterThan(flowVersion);
    expect(map.version).toBe(shoreVersion);
    expect(uniforms.pondContactCount!.value).toBe(1);
  });

  it('delivers the same landings across dropped frames and replay without phantom steps on takeover', () => {
    const {pond,terrain,surface,uniforms} = pondScene(true,true);
    const ranger = new Group();
    ranger.scale.setScalar(1.13);
    const hits: PixelPondContact[] = [];
    const walk = createPondWalk(ranger,terrain,surface.position.y,pond,hit=>hits.push(hit));
    walk.advance(1.86);
    walk.takeOver();
    walk.advance(4);
    expect(hits).toEqual([]);
    walk.reset();
    walk.advance(2.1);
    walk.advance(0);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.time).toBe(1.875);
    expect(hits[0]!.x).toBeCloseTo(6.48);
    const {x,z,time,strength} = hits[0]!;
    expect((uniforms.pondContacts!.value as Float32Array).slice(0,4)).toEqual(new Float32Array([x,z,time,strength]));
    walk.advance(4.9);
    const route = hits.splice(0);
    expect(route.map(hit=>hit.time)).toEqual([1.875,4.375,4.625,4.875,5.125]);
    walk.reset();
    expect(uniforms.pondContactCount!.value).toBe(0);
    for (let i=0;i<168;i++) walk.advance(1/24);
    expect(hits).toEqual(route);
    walk.takeOver();
    walk.advance(.5,Math.PI);
    expect(hits.slice(route.length).map(hit=>hit.time)).toEqual([7.125,7.375]);
    walk.advance(1);
    expect(hits).toHaveLength(route.length+2);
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
