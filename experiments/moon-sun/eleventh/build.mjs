import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';

export const out = join(root,'test-results/pixel-environment/eleventh');
const here = import.meta.dirname;
// Only the experiment's world uses the additional deferred shader. All other
// consumers (light management, pond reflections) use the original module.
const study = {
  name: 'pond-lighting-study',
  setup(build) {
    const world = join(root, 'packages/plugin-pixel-world/src/world.ts');
    build.onResolve({filter:/^\.\/lighting$/}, args => {
      if (args.importer === world) return {path:join(here,'lighting.ts')};
    });
  },
};
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),[study]);
