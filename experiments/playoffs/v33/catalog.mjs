import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { bundle } from '../modules.mjs';

const read = path => readFileSync(resolve(import.meta.dirname, path), 'utf8');
export const protocol = JSON.parse(read('protocol.json'));
const games = protocol.groups.flatMap(g => g.games.map(game => ({ ...game, turns: g.id === 'snow' })));
const imports = (symbol, path) => games.map(({ id }) => `import {${symbol} as ${symbol}_${id}} from './${id}/${path}';`).join('\n');
const publicCode = `${imports('rules', 'core/game')}\n${imports('view', 'view')}
import {start} from './client';
start({${games.map(({ id }) => `${id}:{rules:rules_${id},view:view_${id}}`)}});`;
const browser = await build({ stdin: { contents: publicCode, resolveDir: import.meta.dirname }, bundle: true,
  write: false, format: 'esm', platform: 'browser', target: 'es2022' });
const { api, bytes } = await bundle(`export {replay,continues} from './v33/core/tape';\n${games.map(({ id }) =>
  `export {rules as ${id}} from './v33/${id}/core/game';`).join('\n')}`);
export const catalog = new Map(games.map(game => [game.id, { ...game, rules: api[game.id] }]));
export const context = { catalog, protocol, replay: api.replay, continues: api.continues };
export const assets = new Map([
  ['/', ['text/html', read('index.html')]],
  ['/arcade.css', ['text/css', read('arcade.css')]],
  ['/play.js', ['text/javascript', browser.outputFiles[0].text]],
]);
const hash = createHash('sha256').update(bytes).update(read('protocol.json')).update(read('session.mjs'));
for (const [, text] of assets.values()) hash.update(text);
export const buildId = hash.digest('hex').slice(0, 20);
