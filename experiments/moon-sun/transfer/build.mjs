import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { bundle, root } from '../build.mjs';

export const src = import.meta.dirname;
export const out = join(root,'test-results/moon-sun-transfer');
export const ridge = join(out,'ridge');

export async function buildFolio() {
  const viewer = await build({...bundle,entryPoints:[join(src,'viewer.ts')]});
  const html = readFileSync(join(src,'index.html'),'utf8');
  const license = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'index.html'),html.replace('<script type="module" src="./viewer.ts"></script>',()=>
    `<script>/*! ${license} */\n${viewer.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`));
}
