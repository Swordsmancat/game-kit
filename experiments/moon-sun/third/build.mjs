import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { bundle, root } from '../build.mjs';

const dir = import.meta.dirname;
const out = join(root, 'test-results/moon-sun-third');
const { outputFiles } = await build({ ...bundle, entryPoints:[join(dir,'viewer.ts')] });
const page = readFileSync(join(dir,'index.html'),'utf8');
const notice = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
mkdirSync(out, { recursive:true });
writeFileSync(join(out,'index.html'),page.replace('<script type="module" src="./viewer.ts"></script>', () =>
  `<script>/*! ${notice} */\n${outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`));
console.log('Offline folio:', out);
