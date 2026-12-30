import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';
import { coverageStudy } from '../twelfth/coverageBuild.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/fourteenth');
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),[
  coverageStudy(join(here,'../twelfth/lighting.ts'),here),
]);
