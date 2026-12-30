import { BoxGeometry, Mesh, Vector3, WebGLRenderTarget } from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyPixelWorldLook, createPixelLocalLights, emberLook, validatePixelLocalLightLook,
  type PixelLighting, type PixelLocalLightLook, type PixelWorldLook,
} from '@game-kit/plugin-pixel-world';
import { createLighting } from '../packages/plugin-pixel-world/src/lighting';
import { pixelPainter } from '../packages/plugin-pixel-world/src/material';
import { createRanger } from '../packages/plugin-pixel-world/example/ranger';

const base: PixelWorldLook = {
  kind:'pixel-world/v1', daylight:.83, turn:0, height:1, bands:5, ink:.87, rays:.3,
  sunTint:'#ffffff', sunPower:1, skyTint:'#ffffff', skyPower:1, lampTint:'#ffffff', lampPower:1,
  exposure:1, saturation:1,
};
const off = { id:'left', power:false, tint:'#ffffff', intensity:1 };
const blue = { id:'right', power:true, tint:'#4080ff', intensity:.5 };
const look: PixelLocalLightLook = { kind:'pixel-world/local-lights-v1', base, lights:[off], protect:['left'] };
const ids = ['left','right'];

function scene() {
  const paint = pixelPainter({ value:0 }, { value:1 }, { value:false }, new Set());
  const left = { x:0, y:1, z:0, radius:4, color:0xffffff, intensity:1.5, halo:.8 };
  const right = { ...left, x:1 };
  const lighting: PixelLighting = {
    sun:new Vector3(0,1,0), daylight:1, bands:5, ink:1, rays:.3, mistFloor:0, mistCeiling:6, wind:1, lights:[left,right],
  };
  const shared = paint({ color:0xffdd88, emissive:.9 });
  const a = new Mesh(new BoxGeometry(), shared);
  const b = new Mesh(a.geometry, shared);
  return { paint, lighting, left, right, shared, a, b, fixtures:[
    { id:'left', light:left, emitters:[a] }, { id:'right', light:right, emitters:[b] },
  ] };
}

function lightingPass() {
  return createLighting(new WebGLRenderTarget(2,2,{ count:2 }), new WebGLRenderTarget(2,2), { value:0 });
}

describe('named Pixel World fixtures', () => {
  it('rejects duplicate bindings before detaching any shared emitter', () => {
    const s = scene();
    const [a,b] = [s.fixtures[0]!,s.fixtures[1]!];
    expect(() => createPixelLocalLights(s,[a,{ ...b, id:a.id }])).toThrow(/Duplicate fixture/);
    expect(() => createPixelLocalLights(s,[a,{ ...b, light:s.left }])).toThrow(/Duplicate light/);
    expect(() => createPixelLocalLights(s,[a,{ ...b, emitters:[s.a] }])).toThrow(/Duplicate emitter/);
    expect(s.a.material).toBe(s.shared);
    expect(s.lighting.localLights).toBeUndefined();
  });

  it('keeps the previous spill and emitter when a later entry is stale or malformed', () => {
    const s = scene(), locals = createPixelLocalLights(s,s.fixtures), pass = lightingPass();
    locals.apply([off]);
    const dark = s.a.material.uniforms.tint!.value.clone();
    for (const bad of [{ ...blue,id:'removed' }, { ...blue,id:'left' }, { ...blue,tint:'blue' },
      { ...blue,intensity:NaN }, { ...blue,intensity:2.1 }, { ...blue,power:1 }, { ...blue,halo:0 }]) {
      expect(() => locals.apply([{ ...off,power:true },bad])).toThrow();
      pass.update(s.lighting);
      expect(pass.uniforms.tints.value[0]!.toArray()).toEqual([0,0,0,0]);
      expect(s.a.material.uniforms.tint!.value).toEqual(dark);
      expect(s.a.material.uniforms.glow!.value).toBe(0);
      expect(s.b.material.uniforms.glow!.value).toBe(.9);
      expect(s.shared.uniforms.glow!.value).toBe(.9);
    }
    locals.dispose();
    expect(s.a.material).toBe(s.shared);
    expect(s.b.material).toBe(s.shared);
  });

  it('composes local edits with live motion, list reordering and night grade, then undoes exactly', () => {
    const s = scene(), locals = createPixelLocalLights(s,s.fixtures), pass = lightingPass();
    const material = s.b.material, geometry = s.b.geometry;
    locals.apply([off,blue]);
    const unbound = { ...s.left, x:9 };
    s.lighting.lights = [s.right,unbound,s.left];
    s.right.z = 3;
    s.right.intensity = .75;
    applyPixelWorldLook(s.lighting, { ...base, daylight:.02, lampPower:2 });
    pass.update(s.lighting);
    expect(pass.uniforms.bulbs.value[0]!.z).toBe(3);
    const colors = pass.uniforms.tints.value;
    expect(colors[0]!.x).toBeCloseTo(.75*64/255);
    expect(colors[0]!.z).toBeCloseTo(.75);
    expect(colors[0]!.w).toBe(.8);
    expect(colors[1]!.x).toBeCloseTo(3);
    expect(colors[2]!.toArray()).toEqual([0,0,0,0]);
    expect(material.uniforms.glow!.value).toBe(.45);
    expect(material.uniforms.tint!.value.r).toBeLessThan(material.uniforms.tint!.value.b);
    locals.apply([]);
    pass.update(s.lighting);
    expect(colors[0]!.x).toBeCloseTo(1.5);
    expect(colors[2]!.x).toBeCloseTo(3);
    expect(s.b.material).toBe(material);
    expect(s.b.geometry).toBe(geometry);
    expect(material.uniforms.tint!.value).toEqual(s.shared.uniforms.tint!.value);
    expect(material.uniforms.glow!.value).toBe(.9);
    expect(s.right.z).toBe(3);
    expect(s.right.intensity).toBe(.75);
  });

  it('switches the posed ranger lantern independently of the luminous sword', () => {
    const s = scene(), ranger = createRanger(s.paint,true), pass = lightingPass();
    const glass = ranger.emitter!, blade = glass.material;
    const locals = createPixelLocalLights(s,[{ id:'left', light:ranger.lantern, emitters:[glass] }]);
    s.lighting.lights = [ranger.lantern];
    const start = ranger.lantern.x;
    locals.apply([off]);
    ranger.root.position.x += 5;
    ranger.update(1.4,true,.14);
    pass.update(s.lighting);
    expect(pass.uniforms.bulbs.value[0]!.x).toBeGreaterThan(start+2);
    expect(pass.uniforms.tints.value[0]!.w).toBe(0);
    expect(glass.material.uniforms.glow!.value).toBe(0);
    expect(blade.uniforms.glow!.value).toBe(.9);
    locals.apply([]);
    pass.update(s.lighting);
    expect(pass.uniforms.tints.value[0]!.w).toBe(ranger.lantern.halo);
    expect(glass.material.uniforms.glow!.value).toBe(.9);
  });

  it('keeps a locked shore light across weather edits and rejects scene data in the look', () => {
    const pond = { weather:'night', enabled:true, reflection:2, wetness:.4, rain:0 };
    const source = { kind:'pixel-world/pond-v1', lighting:base, brassHighlight:1, pond };
    const input: unknown = JSON.parse(JSON.stringify({ ...look, base:source, lights:[off,blue] }));
    validatePixelLocalLightLook(input,ids,look);
    for (const weather of ['sun','rain','after','night']) {
      const edit = { ...input, base:{ ...source, pond:{ ...pond, weather } } };
      validatePixelLocalLightLook(edit,ids,input);
      expect(() => validatePixelLocalLightLook({ ...edit, lights:[blue] },ids,input)).toThrow(/Protected/);
    }
    for (const patch of [{ weather:'fog' },{ rain:NaN },{ wetness:-.1 },{ reflection:2.01 },{ enabled:1 },{ yaw:1 }]) {
      const edited = { ...source, pond:{ ...pond, ...patch } };
      expect(() => validatePixelLocalLightLook({ ...input, base:edited },ids)).toThrow(/pond/);
    }
    for (const art of ['original', false, 3, null]) {
      expect(() => validatePixelLocalLightLook({ ...input, base:{ ...source, art } },ids)).toThrow(/pond art/);
    }
    expect(() => validatePixelLocalLightLook({ ...input, base:{ ...source, frame:72 } },ids)).toThrow(/Unknown/);
    expect(() => validatePixelLocalLightLook(input,['left'])).toThrow(/Unknown fixture/);
  });

  it('keeps the ember material choice separate from lighting and locked fixtures on all forest routes', () => {
    const lighting = { ...emberLook, exposure:.81 };
    for (const route of [
      { kind:'pixel-world/woodland-v1' },
      { kind:'pixel-world/woodland-v2', crownCutout:true, wideRing:false },
      { kind:'pixel-world/pond-v1', pond:{ weather:'after', enabled:true, reflection:.9, wetness:1, rain:0 } },
      { kind:'pixel-world/pond-v1', art:'eighth', pond:{ weather:'night', enabled:true, reflection:1, wetness:.73, rain:1 } },
      { kind:'pixel-world/pond-v1', art:'hd', pond:{ weather:'night', enabled:true, reflection:1, wetness:.73, rain:1 } },
    ]) {
      const forest = { ...route, style:'ember', lighting, brassHighlight:.8 };
      const saved: unknown = JSON.parse(JSON.stringify({ ...look, base:forest }));
      validatePixelLocalLightLook(saved,ids,look);
      expect(saved.base).toEqual(forest);
      for (const style of ['unknown',null,1]) {
        expect(() => validatePixelLocalLightLook({ ...look, base:{ ...forest, style } },ids)).toThrow(/style/);
      }
      expect(() => validatePixelLocalLightLook({ ...saved, lights:[] },ids,look)).toThrow(/Protected/);
    }
    expect(() => validatePixelLocalLightLook({ ...look, base:{ ...lighting, style:'ember' } },ids)).toThrow(/Unknown/);
  });

  it('validates nested woodland settings and prevents an imported edit from dropping or changing a lock', () => {
    const woods = { kind:'pixel-world/woodland-v2', lighting:base, brassHighlight:.6, crownCutout:true, wideRing:false };
    const imported: unknown = JSON.parse(JSON.stringify({ ...look, base:woods, lights:[off,blue] }));
    validatePixelLocalLightLook(imported,ids,look);
    expect(imported.base).toEqual(woods);
    expect(() => validatePixelLocalLightLook({ ...look, lights:[blue] },ids,look)).toThrow(/Protected/);
    expect(() => validatePixelLocalLightLook({ ...look, protect:[] },ids,look)).toThrow(/Protected/);
    expect(() => validatePixelLocalLightLook({ ...look, protect:['old'] },ids)).toThrow(/Unknown protected/);
    expect(() => validatePixelLocalLightLook({ ...look, protect:['left','left'] },ids)).toThrow(/Duplicate/);
    expect(() => validatePixelLocalLightLook({ ...look, base:{ ...woods, wideRing:1 } },ids)).toThrow(/wideRing/);
    expect(() => validatePixelLocalLightLook({ ...look, base:{ ...base, lights:[] } },ids)).toThrow(/Unknown/);
  });
});
