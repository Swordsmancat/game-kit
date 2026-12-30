import {copyFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../build.mjs';
import {emitGallery} from '../galleryBuild.mjs';
import {coverageStudy} from '../twelfth/coverageBuild.mjs';
import {adapterHash,drawingHash} from './freeze.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/eighteenth');
if(drawingHash!=='665449a508a22dcc9e4c22a931940fadcc4ad34e903eb6740073a6a7981a673e') {
  throw new Error('树冠绘制代码与换件前的版本不同，请先单独登记新实验。');
}
if(adapterHash!=='166465ffd51fb9b964cbf58e08a1f43de2125567f23a115d78baee10f94ab8a5') {
  throw new Error('复测用的导入、材质和场景适配已改变，请单独登记新实验。');
}
export const hooks=[
  {name:'transfer-study',setup(build) {
    build.onResolve({filter:/^\.\/steps$/},args=>{
      if(args.importer===join(here,'../eighth/art.ts')) return {path:join(here,'../fifteenth/guides.ts')};
    });
    build.onLoad({filter:/\.(obj|mtl)$/},args=>({contents:readFileSync(args.path,'utf8'),loader:'text'}));
  }},
  coverageStudy(join(here,'../twelfth/lighting.ts'),join(here,'../seventeenth')),
];
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),[
  hooks[0],coverageStudy(join(here,'lighting.ts'),join(here,'../seventeenth')),
]);
copyFileSync(join(here,'compare.html'),join(out,'compare.html'));
