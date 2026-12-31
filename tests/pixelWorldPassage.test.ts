import { ShaderMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createPassageCamera, passageFrames, passageYaw } from '../packages/plugin-pixel-world/example/passage';
import { bindLeafFocus } from '../packages/plugin-pixel-world/src/focus';
import { pixelPainter } from '../packages/plugin-pixel-world/src/material';
import { createPixelFocus } from '../packages/plugin-pixel-world/src/vegetation';

function scene() {
  const foot = new Vector3(.16, .92, -1.22);
  const view = {x:0, y:0, z:0, yaw:0, elevation:.5, pixelsPerMetre:20};
  return {foot, view, camera:createPassageCamera(view, foot)};
}

it('retains the posed snapshot across a canopy replacement and drops the previous weapon on reuse', () => {
  const focus = createPixelFocus();
  const foot = new Vector3(1, 2, 3), bladeTip = new Vector3(4, 5, 6);
  const old = new ShaderMaterial(), next = new ShaderMaterial();
  bindLeafFocus(old, focus);
  focus.setFocus([{foot, bladeTip}]);
  foot.set(7, 8, 9);
  bladeTip.set(10, 11, 12);
  old.dispose();
  bindLeafFocus(next, focus);
  const {focusCount, focusFoot, focusTip} = next.uniforms;
  expect(focusCount!.value).toBe(1);
  expect(focusFoot!.value[0].toArray()).toEqual([1, 2, 3, 1]);
  expect(focusTip!.value[0].toArray()).toEqual([4, 5, 6]);
  focus.setFocus([{foot}]);
  expect(focusFoot!.value[0].toArray()).toEqual([7, 8, 9, 0]);
  focus.clear();
  expect(focusCount!.value).toBe(0);
  next.dispose();
});

it('rejects a fifth focus without partially replacing the four visible poses', () => {
  const focus = createPixelFocus(), canopy = new ShaderMaterial();
  bindLeafFocus(canopy, focus);
  const poses = [1, 2, 3, 4].map(x => ({foot: new Vector3(x, 0, 0)}));
  focus.setFocus(poses);
  expect(() => focus.setFocus([{foot: new Vector3()}, ...poses])).toThrow(RangeError);
  expect(canopy.uniforms.focusCount!.value).toBe(4);
  expect(canopy.uniforms.focusFoot!.value.map(({x}: {x: number}) => x)).toEqual([1, 2, 3, 4]);
  canopy.dispose();
});

it.each([-.01, 1.01, NaN])('rejects invalid occlusion softness %s before allocating a material', softness => {
  const owned = new Set<ShaderMaterial>();
  const paint = pixelPainter({value:0}, {value:1}, {value:false}, owned);
  expect(() => paint({occlusion:{center:new Vector3(), radius:.5, softness}})).toThrow(RangeError);
  expect(owned.size).toBe(0);
});

it('crosses the yaw seam by the short arc in either direction', () => {
  const near = Math.PI - .2;
  expect(passageYaw(near, -near, .5)).toBeCloseTo(Math.PI);
  expect(passageYaw(-near, near, .5)).toBeCloseTo(-Math.PI);
});

it('holds through the swing, widens afterwards and reconstructs contact on a backwards seek', () => {
  const {camera, view} = scene();
  camera.frame(91, true, true);
  const planted = {...view};
  for (const f of [92, 98, 101, 107, 111]) {
    camera.frame(f, true, false);
    expect(view).toEqual(planted);
  }
  camera.frame(127, true, false);
  expect(view.pixelsPerMetre).toBeLessThan(planted.pixelsPerMetre);
  const widening = view.pixelsPerMetre;
  camera.frame(passageFrames - 1, true, false);
  expect(view.pixelsPerMetre).toBeLessThan(widening);
  camera.frame(98, true, true);
  expect(view).toEqual(planted);
});

it('keeps the displayed framing on handoff and follows only the foot delta until an explicit cue', () => {
  const {camera, foot, view} = scene();
  camera.frame(62, true, true);
  const before = {...view};
  camera.release();
  camera.frame(62, true, false);
  expect(view).toEqual(before);
  view.yaw += .35;
  view.elevation += .12;
  view.pixelsPerMetre -= 2;
  const turned = {...view};
  foot.add(new Vector3(1.2, .56, -.68));
  camera.frame(98, true, false);
  camera.frame(passageFrames - 1, true, false);
  expect(view.x).toBeCloseTo(turned.x + 1.2);
  expect(view.y).toBeCloseTo(turned.y + .56);
  expect(view.z).toBeCloseTo(turned.z - .68);
  expect(view).toMatchObject({yaw:turned.yaw, elevation:turned.elevation, pixelsPerMetre:turned.pixelsPerMetre});
  camera.frame(62, true, true);
  expect(view).toMatchObject({yaw:before.yaw, elevation:before.elevation, pixelsPerMetre:before.pixelsPerMetre});
});

it('keeps manual offsets on the original orbit but clears them on an absolute seek', () => {
  const {camera, view} = scene();
  camera.frame(98, false, true);
  view.yaw -= .4;
  view.pixelsPerMetre += 2;
  camera.frame(143, false, false);
  const adjusted = {...view};
  camera.frame(143, false, true);
  expect(adjusted.yaw).toBeCloseTo(view.yaw - .4);
  expect(adjusted.pixelsPerMetre).toBeCloseTo(view.pixelsPerMetre + 2);
});
