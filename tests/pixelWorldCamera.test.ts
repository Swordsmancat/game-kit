import { expect, it } from 'vitest';
import { snapPixelView } from '@game-kit/plugin-pixel-world/pure';

it.each([0, Math.PI/4, -1.31, Math.PI])('preserves signed projected motion across a texel at yaw %s', yaw => {
  const elevation = .62;
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.sin(elevation), v = Math.cos(elevation);
  for (const p of [-15.51, -15.50, -15.49, 0, .49, .50, .51, 12.35]) {
    const up = .21 - p;
    const view = { x: (c*p-s*h*up)/23, y: v*up/23, z: (-s*p-c*h*up)/23, pixelsPerMetre: 23, yaw, elevation };
    const {x,y,z,offsetX,offsetY} = snapPixelView(view);
    const a = (x*c-z*s)*23, b = (v*y-h*(s*x+c*z))*23;
    expect(a).toBeCloseTo(Math.round(a),10);
    expect(b).toBeCloseTo(Math.round(b),10);
    expect(Math.max(Math.abs(offsetX),Math.abs(offsetY))).toBeLessThanOrEqual(.5);
    expect(a+offsetX).toBeCloseTo(p,10);
    expect(b+offsetY).toBeCloseTo(up,10);
    expect(v*(s*x+c*z)+h*y).toBeCloseTo(0,10);
  }
});

it('rejects nonpositive or nonfinite pixel scales', () => {
  for (const pixelsPerMetre of [0,-1,NaN,Infinity]) {
    expect(() => snapPixelView({x:0,y:0,z:0,elevation:.5,yaw:0,pixelsPerMetre})).toThrow(RangeError);
  }
});
