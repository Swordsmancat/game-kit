import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateBallot } from './results.mjs';
import { loadFrozen } from './study.mjs';

const [directory, id, portArg = '4210'] = process.argv.slice(2);
const port = Number(portArg);
if (!directory || !/^[a-f0-9-]{36}$/.test(id) || !Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('Usage: node experiments/ablation/play.mjs <study-directory> <ballot-id> [port]');
}
const root = resolve(directory);
const folder = join(root, 'blind', id);
const answerPath = join(folder, 'answers.json');
const lock = join(root, `${id}.locked.json`);
const order = JSON.parse(readFileSync(join(root, `${id}.order.json`), 'utf8'));
const study = JSON.parse(readFileSync(join(root, 'study.json'), 'utf8'));
const v2 = study.protocol?.version === 2;
const frozen = loadFrozen(root, study);
if (order.build !== frozen.build || order.id !== id) throw new Error('Wrong ballot build');
const games = new Map();
for (const group of order.groups) {
  for (const { code } of group.games) {
    const file = `${code}.html`;
    const bytes = readFileSync(join(folder, file));
    if (!bytes.equals(readFileSync(join(root, 'frozen', file)))) throw new Error('Changed game');
    games.set('/game/' + code, bytes);
  }
}
const assets = new Map([
  ['/', 'text/html', 'play.html'],
  ['/play.js', 'text/javascript', 'play.js'],
  ['/play.css', 'text/css', 'play.css'],
  ['/mark.svg', 'image/svg+xml', 'mark.svg'],
].map(([url, mime, file]) => [url, [mime, readFileSync(join(import.meta.dirname, file))]]));
const host = '127.0.0.1';
const origin = `http://${host}:${port}`;
function current() {
  const locked = existsSync(lock);
  const bytes = readFileSync(locked ? lock : answerPath);
  return { locked, revision: createHash('sha256').update(bytes).digest('hex'), answer: JSON.parse(bytes) };
}
function apply(state, op) {
  const group = state.answer.groups[op.group];
  if (!Number.isInteger(op.group) || !group) throw new Error('未知题目');
  if (op.action === 'rate') {
    const game = group.games[op.index];
    if (!Number.isInteger(op.index) || !game || op.code !== game.code || typeof op.reason !== 'string' || op.reason.length > 800) {
      throw new Error('作品或评价格式无效');
    }
    game.played = true;
    game.reason = op.reason.trim();
    if (v2) game.ratings = op.ratings;
    else Object.assign(game, { continue: op.continue, fit: op.fit });
  } else if (op.action === 'pick') {
    if (v2) {
      if (typeof op.metric !== 'string' || !Object.hasOwn(study.protocol.metrics, op.metric)) throw new Error('未知评价项');
      group.picks[op.metric] = op.pick;
    } else group.pick = op.pick;
  } else throw new Error('未知操作');
  validateBallot(order, state.answer);
  const tmp = answerPath + '.tmp';
  writeFileSync(tmp, JSON.stringify(state.answer, null, 2));
  renameSync(tmp, answerPath);
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'");
  function send(status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  }
  try {
    if (req.headers.host !== `${host}:${port}`) return res.writeHead(403).end();
    if (req.method === 'GET' && assets.has(req.url)) {
      const [mime, bytes] = assets.get(req.url);
      return res.writeHead(200, { 'Content-Type': `${mime}; charset=utf-8` }).end(bytes);
    }
    if (req.method === 'GET' && games.has(req.url)) {
      res.setHeader('Content-Security-Policy', "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; frame-ancestors 'self'; base-uri 'none'");
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(games.get(req.url));
    }
    if (req.url !== '/answer') return res.writeHead(404).end();
    if (req.method === 'GET') return send(200, current());
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
      return res.writeHead(403).end();
    }
    let data = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      data += chunk;
      if (data.length > 8192) return res.writeHead(413).end();
    }
    const op = JSON.parse(data);
    const state = current();
    if (op.revision !== state.revision || state.locked || existsSync(join(root, 'revealed'))) {
      return send(409, { error: '记录已变化或已锁定，请刷新页面。' });
    }
    if (op.action === 'lock') {
      const result = spawnSync(process.execPath, [join(import.meta.dirname, 'run.mjs'), 'lock', root, id], { encoding: 'utf8' });
      if (result.status !== 0) return send(409, { error: '未能锁票，请检查本机记录。' });
    } else apply(state, op);
    send(200, current());
  } catch (error) {
    console.error(error.message);
    send(400, { error: '未保存，请检查选择和评语。' });
  }
}).listen(port, host, () => console.log(`Blind play ready at ${origin}/`));
