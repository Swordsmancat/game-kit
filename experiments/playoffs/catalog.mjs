import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

export const root = import.meta.dirname;
const edition = process.argv.includes('--v31') ? 'v31' : '.';
export const read = file => readFileSync(resolve(root,
  file === 'entries.json' || file === 'protocol.json' ? edition : '.', file), 'utf8');
export const slots = JSON.parse(read('entries.json'));
export const protocol = JSON.parse(read('protocol.json'));
export const { briefs } = protocol;
const entries = Object.entries(slots);
if (entries.length !== briefs.length * 2) throw Error('Unexpected game count');
for (const { id } of briefs) {
  for (const arm of ['direct', 'kit']) {
    if (entries.filter(([, s]) => s.brief === id && s.condition === arm).length !== 1) throw Error(`Incomplete pair ${id}`);
  }
}

export async function bundle(source, alias) {
  const result = await build({ stdin: { contents: source, resolveDir: root }, alias,
    write: false, bundle: true, platform: 'node', format: 'esm', target: 'node22' });
  const bytes = result.outputFiles[0].contents;
  const api = await import('data:text/javascript;base64,' + Buffer.from(bytes).toString('base64'));
  return { bytes, api };
}

// Only the server imports the game code. The browser receives the active frame, never a registry.
const imports = entries.map(([key], i) => `import {rules as r${i}} from './entries/${key}/src/core/game';
import {render as v${i}} from './entries/${key}/src/view';`).join('\n');
const exports = entries.map(([key], i) => `'${key}':{rules:r${i},render:v${i}}`).join(',');
export const { bytes, api: { default: catalog } } = await bundle(`${imports}\nexport default {${exports}}`);

export const assets = new Map([
  ['/', ['text/html', read('index.html')]],
  ['/studio.css', ['text/css', read('studio.css')]],
  ['/play.js', ['text/javascript', read('play.js')]],
  ['/controls.js', ['text/javascript', read('controls.js')]],
  ['/ballot.js', ['text/javascript', read('ballot.js')]],
]);
const hash = createHash('sha256').update(bytes).update(read('protocol.json')).update(read('entries.json')).update(read('session.mjs'));
for (const [, text] of assets.values()) hash.update(text);
export const buildId = hash.digest('hex').slice(0, 20);
