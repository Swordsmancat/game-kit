import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { bundle, root } from './build.mjs';

// Pack both entries without network requests, including the shared theme and notices.
export async function emitGallery(source, out, entry = join(source,'viewer.ts'), plugins = []) {
  const { outputFiles } = await build({ ...bundle, entryPoints:[entry], plugins });
  const page = readFileSync(join(source,'index.html'),'utf8');
  const notice = ['node_modules/three/LICENSE','packages/plugin-pixelfx/vendor/LICENSE','packages/plugin-pixelfx/vendor/NOTICE.md']
    .map(file => file+'\n'+readFileSync(join(root,file),'utf8')).join('\n');
  const offline = page
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,href)=>`<style>\n${readFileSync(join(source,href),'utf8')}</style>`)
    .replace('<script type="module" src="./viewer.ts"></script>', () =>
      `<script>/*! ${notice} */\n${outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
  mkdirSync(out, { recursive:true });
  writeFileSync(join(out,'index.html'),offline);
  console.log('Offline gallery:', out);
}
