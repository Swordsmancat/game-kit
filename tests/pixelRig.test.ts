import { describe, expect, it } from 'vitest';
import { cyclePixelPose, samplePixelPose, pixelAnchor, pixelJoint, pixelDebris } from '@game-kit/plugin-pixel-stage/pure';

describe('art-space pose sampling', () => {
  it('delays a loose part without shifting its handoff poses or the supporting limb', () => {
    const keys = [[0, 5, 5], [.5, 9, 9], [1, 8, 8]];
    expect(samplePixelPose(keys, .5, [0, .25])).toEqual([9, 7]);
    expect(samplePixelPose(keys, 1, [0, .25])).toEqual([8, 8]);
    expect(cyclePixelPose([42, 5, 8], [0, 2, 2], [0, 0, .25], .25)).toEqual([42, 7, 8]);
  });
  it('keeps a bent limb on the selected side and straightens at the reach limit', () => {
    expect(pixelJoint([3, 5], [9, 5], 5, 5, -1)).toEqual([6, 1]);
    expect(pixelJoint([3, 5], [9, 5], 5, 5, 1)).toEqual([6, 9]);
    expect(pixelJoint([3, 5], [30, 5], 5, 7, 1)).toEqual([8, 5]);
    expect(pixelJoint([3, 5], [3, 5], 5, 5, -1)).toEqual([3, 0]);
  });
  it('detaches at the rotated socket and reaches the authored landing point', () => {
    const socket = pixelAnchor([120, 60], Math.PI / 2, 14, 6);
    expect(socket).toEqual([114, 74]);
    expect(pixelDebris(socket, .5, -34, 100, 32, 3)).toEqual({x:97,y:57,angle:1.5});
    expect(pixelDebris(socket, 1, -34, 100, 32, 3)).toEqual({x:80,y:106,angle:3});
  });
});
