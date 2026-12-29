import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../scripts/workspaceAliases.mjs';

export const here = import.meta.dirname;
export const root = resolve(here, '../..');
export const out = join(root, 'test-results/moon-sun');
export const alias = discoverWorkspaceAliases(root);
export const bundle = {bundle:true, write:false, minify:true, format:'iife', target:'es2022', alias};
export const channel = process.env.E2E_CHANNEL ?? 'msedge';
export const launch = channel === 'bundled' ? {} : {channel};

export async function buildViewer() {
  const code = await build({...bundle,entryPoints:[join(here,'viewer.ts')]});
  const source = readFileSync(join(here,'index.html'),'utf8');
  const license = readFileSync(join(root, 'node_modules/three/LICENSE'),'utf8');
  const html = source.replace('<script type="module" src="./viewer.ts"></script>', () =>
    `<script>/*! ${license} */\n${code.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'index.html'),html);
}
