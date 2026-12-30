import {createHash} from 'node:crypto';
import {copyFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {emitGallery} from '../galleryBuild.mjs';
import {visibilityPass,out} from './hook.mjs';

const here=import.meta.dirname;
const hash=createHash('sha256');
for(const name of ['samples.ts','candidates.ts','contour.ts','tracking.ts','identity.ts','resolve.ts','raster.ts','settings.ts','hook.mjs']) {
  hash.update(name+'\n').update(readFileSync(join(here,name),'utf8').replaceAll('\r\n','\n'));
}
export const shaderHash=hash.digest('hex');
console.log('Visibility pipeline',shaderHash);
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),[visibilityPass(join(here,'raster.ts'))]);
copyFileSync(join(here,'compare.html'),join(out,'compare.html'));
