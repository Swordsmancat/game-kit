import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';
import { coverageStudy } from '../twelfth/coverageBuild.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/thirteenth');
mkdirSync(out,{recursive:true});
const {leaves,water,...quay}=JSON.parse(execFileSync('python',[join(here,'export.py'),out],{encoding:'utf8'}));
function inputs(data) {
  return {name:'source-quay',setup(build){
    build.initialOptions.define=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,JSON.stringify(v)]));
  }};
}
await emitGallery(here,out,join(here,'viewer.ts'),[inputs({__QUAY__:quay})]);
await emitGallery(join(here,'../eighth'),join(out,'pond'),join(here,'pond/viewer.ts'),[
  coverageStudy(join(here,'pond/lighting.ts')),
  inputs({__QUAY__:{...quay,on:undefined,off:undefined,pieces:[]},__LEAVES__:leaves,__WATER__:water}),
]);
