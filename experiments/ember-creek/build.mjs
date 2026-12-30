import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../scripts/workspaceAliases.mjs';

const here = import.meta.dirname, root = resolve(here, '../..');
const out = join(root, 'test-results/ember-creek');
const result = await build({
  entryPoints:[join(here, 'viewer.ts')], alias:discoverWorkspaceAliases(root),
  bundle:true, write:false, target:'es2022', format:'iife', minify:true, metafile:true,
});
const inputs = Object.keys(result.metafile.inputs);
if (inputs.some(path => /experiments\/(?!ember-creek\/)/.test(path))) throw Error('Unexpected experiment dependency');
const notices = ['node_modules/three/LICENSE','packages/plugin-pixelfx/vendor/LICENSE','packages/plugin-pixelfx/vendor/NOTICE.md']
  .map(path => readFileSync(join(root, path),'utf8')).join('\n');
const html = readFileSync(join(here,'index.html'),'utf8').replace('<script type="module" src="./viewer.ts"></script>',
  () => `<script>/*! ${notices} */\n${result.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'index.html'),html);
console.log(`Self-contained preview: ${out}/index.html (${inputs.length} source files, no other experiment imports)`);
