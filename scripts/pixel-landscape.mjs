import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({options: {init: {type:'string'}}});
if (!values.init) throw new Error('Expected --init <new directory>');
const dir = resolve(values.init);
const source = resolve(import.meta.dirname, '../packages/plugin-pixel-world/example/mill');
mkdirSync(dirname(dir), {recursive:true});
mkdirSync(dir); // A previous or independently edited project must never be replaced.
for (const file of ['index.html', 'preview.ts', 'mill.ts', 'canopy.ts', 'leaf.ts']) copyFileSync(join(source,file),join(dir,file));
console.log(JSON.stringify({ directory:dir, entry:'index.html', landscape:'mill.ts',
  runtime:['@game-kit/plugin-pixel-world','three'], types:['@types/three'], look:'pixel-world/pond-v1',
  requires:['createPixelLandscape','createPixelWheelSpray'], comparison:'?study=crafted&paused' }));
