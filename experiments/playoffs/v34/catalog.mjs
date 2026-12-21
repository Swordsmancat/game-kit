import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { bundle } from '../modules.mjs';

const read = file => readFileSync(resolve(import.meta.dirname, file), 'utf8');
export const protocol = JSON.parse(read('protocol.json'));
const { api, bytes } = await bundle(`export {games, replay, continues} from './v34/core/table';`);
const entries = protocol.groups.flatMap(g => g.games);
export const catalog = new Map(entries.map(game => [game.id, { ...game, turns: false, rules: api.games[game.id] }]));
export const context = { protocol, catalog, replay: api.replay, continues: api.continues };
const browser = await build({ entryPoints: [resolve(import.meta.dirname, 'client.ts')], bundle: true,
  write: false, format: 'esm', platform: 'browser', target: 'es2022' });
export const assets = new Map([
  ['/', ['text/html', read('index.html')]],
  ['/arcade.css', ['text/css', read('../v33/arcade.css') + '\n' + read('stage.css')]],
  ['/play.js', ['text/javascript', browser.outputFiles[0].text]],
]);
const hash = createHash('sha256').update(bytes).update(read('protocol.json')).update(read('../v33/session.mjs')).update(read('session.mjs'));
for (const [, text] of assets.values()) hash.update(text);
export const buildId = hash.digest('hex').slice(0, 20);
