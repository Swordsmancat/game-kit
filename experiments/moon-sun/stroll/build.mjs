import { build } from 'esbuild';
import { join } from 'node:path';
import { readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { root, bundle } from '../build.mjs';

const here=import.meta.dirname;
const motion=process.argv.includes('--motion');
const base=join(root,'test-results/moon-sun-stroll');
const out=motion?join(root,'test-results/moon-sun-motion'):base;
const read=(name,dir=base)=>readFileSync(join(dir,'art',name));
const pictures=['chapel','chapel-front','traveler','surface','rainfall','sun',
  ...['rain','after','night'].flatMap(s=>[s,s+'-1',s+'-2',s+'-3'])];
const files=Object.fromEntries(pictures.map(s=>[s,`data:image/png;base64,${read(s+'.png').toString('base64')}`]));
const extra={motionStudy:String(motion)};
if(motion){
  for(const name of readdirSync(join(out,'art'))) if(/^(pool-|vegetation).*\.png$/.test(name)) {
    files[name.slice(0,-4)]=`data:image/png;base64,${read(name,out).toString('base64')}`;
  }
  extra.poolData=read('pool.json',out).toString();
  extra.plants=read('vegetation.json',out).toString();
}
const {outputFiles}=await build({...bundle,entryPoints:[join(here,'src/main.ts')],define:{
  ...extra,images:JSON.stringify(files),lampCores:read('traveler.json').toString(),
  gardenData:read('garden.json').toString(),chapelData:read('chapel.json').toString()
}});
const notices=['LICENSE','NOTICE.md'].map(f=>readFileSync(join(root,'packages/plugin-pixelfx/vendor',f),'utf8')).join('\n');
const html=readFileSync(join(here,'index.html'),'utf8').replace('<script type="module" src="./src/main.ts"></script>',()=>
  `<script>/*! PixelFX weather/rain\n${notices} */\n${outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
writeFileSync(join(out,'index.html'),html);
console.log('Standalone ·',join(out,'index.html'),statSync(join(out,'index.html')).size,'bytes');
