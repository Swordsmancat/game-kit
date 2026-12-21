import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bundle } from '../../modules.mjs';

const read = path => readFileSync(resolve(import.meta.dirname, path), 'utf8');
export const protocol = JSON.parse(read('protocol.json'));
const { briefs } = JSON.parse(read('../../v31/protocol.json'));
const imports = protocol.games.map(({ id }) => `import {stages as ${id}} from './v32/courses/${id}/index';`);
const games = await bundle(`${imports.join('\n')}
export default {${protocol.games.map(g => g.id).join(',')}};`);
export const catalog = protocol.games.map(({ id, name }) => {
  const stages = games.api.default[id];
  if (stages.length !== protocol.levels) throw Error(`Missing stages: ${id}`);
  const original = briefs.find(b => b.id === id);
  return { id, name, palette: original.palette, stages };
});
export const assets = new Map([
  ['/', ['text/html', read('index.html')]],
  ['/studio.css', ['text/css', read('../../studio.css')]],
  ['/controls.js', ['text/javascript', read('../../controls.js')]],
  ['/course.css', ['text/css', read('course.css')]],
  ['/course.js', ['text/javascript', read('course.js')]],
  ['/covers.js', ['text/javascript', read('covers.js')]],
  ['/sound.js', ['text/javascript', read('sound.js')]],
]);
const hash = createHash('sha256').update(games.bytes).update(read('protocol.json')).update(read('session.mjs'));
for (const game of catalog) hash.update(JSON.stringify(game.palette));
for (const [, text] of assets.values()) hash.update(text);
export const buildId = hash.digest('hex').slice(0, 20);
export const learning = await bundle(`export * from './v32/core/learning';`);
