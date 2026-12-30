import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';

const here=import.meta.dirname, root=resolve(here,'../../..');
const out=join(root,'test-results/ember-creek-v2');
const result=await build({entryPoints:[join(here,'viewer.ts')],alias:discoverWorkspaceAliases(root),
  bundle:true, write:false, target:'es2022', format:'iife', minify:true, metafile:true});
const sources=Object.keys(result.metafile.inputs);
if(sources.some(s=>/experiments\/(?!ember-creek\/)/.test(s))) throw Error('Unexpected dependency outside Ember Creek');
const notices=['node_modules/three/LICENSE','packages/plugin-pixelfx/vendor/LICENSE','packages/plugin-pixelfx/vendor/NOTICE.md']
  .map(name=>readFileSync(join(root,name),'utf8')).join('\n');
const page=readFileSync(join(here,'index.html'),'utf8').replace('<script type="module" src="./viewer.ts"></script>',
  ()=>`<script>/*! ${notices} */\n${result.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'index.html'),page);
console.log('V2 offline page',out,sources.filter(s=>s.startsWith('experiments/')));
