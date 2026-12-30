import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';
import { coverageStudy } from '../twelfth/coverageBuild.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/seventeenth');
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),[
  {name:'pond-shape-guides',setup(build) {
    build.onResolve({filter:/^\.\/steps$/},args=>{
      if(args.importer===join(here,'../eighth/art.ts')) return {path:join(here,'../fifteenth/guides.ts')};
    });
  }},
  coverageStudy(join(here,'../twelfth/lighting.ts'),here),
]);
copyFileSync(join(here,'compare.html'),join(out,'compare.html'));
