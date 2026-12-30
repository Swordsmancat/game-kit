import type { createPondWorld } from '../../../packages/plugin-pixel-world/example/pond';
import type { Scene } from 'three';

export type Pond=ReturnType<typeof createPondWorld>;
export const mode={value:2}; // 0 original, 1 inside the original, 2 replace the original
export const subject={value:3}; // willow, lamp or both
export const inspect={value:0};
export const drawings=new WeakMap<Scene,Scene>();

// The old fixture byte holds 1..7. Keep its low nibble for picking. Upper
// bits distinguish a branch fan, a lamp frame and a pane on the same lamp.
export const foliage=16, casing=32, pane=48, painted=64;
export const tags=/* glsl */ `
const int WILLOW=${foliage}, FRAME=${casing}, GLASS=${pane}, PAINTED=${painted};
`;
