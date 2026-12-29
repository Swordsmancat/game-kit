import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';

const out=join(root,'test-results/moon-sun-waters');
const bridge=join(out,'proof/bridge');
// Exercise the previous viewer without writing into either historical gallery.
await emitGallery(import.meta.dirname,out);
await emitGallery(join(import.meta.dirname,'../fourth'),bridge);
const references=join(out,'bridge');
mkdirSync(references,{recursive:true});
for(const folder of ['canal','river']) {
  const source=join(root,'test-results/moon-sun-ripples',folder);
  const target=join(bridge,folder);
  mkdirSync(target,{recursive:true});
  for(const name of readdirSync(source)) {
    if(/\.(png|json)$/.test(name)) copyFileSync(join(source,name),join(target,name));
    if(/^(sun|rain|after|night)-(16|24|72)\.png$/.test(name)) copyFileSync(join(source,name),join(references,name));
  }
}
