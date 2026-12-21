import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { assets, briefs, buildId, catalog, protocol, root, slots } from './catalog.mjs';
import { accept, begin, present } from './session.mjs';

const qa = process.argv.includes('--qa');
const port = (protocol.version === 2 ? 4187 : 4177) + Number(qa);
const host = '127.0.0.1';
const origin = `http://${host}:${port}`;
const dir = resolve(root, '../../test-results/playoffs', qa ? 'qa' : 'players', buildId);
mkdirSync(dir, { recursive: true });
const cookie = (qa ? 'testPair' : 'playPair') + (protocol.version === 2 ? 'V31' : '');
function save(path, session) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(session, null, 2) + '\n');
  renameSync(tmp, path);
}
function answer(req, res, command) {
  const saved = req.headers.cookie?.match(new RegExp(`(?:^|; )${cookie}=([a-f0-9]{32})(?:;|$)`))?.[1];
  const key = saved ?? randomBytes(16).toString('hex');
  const path = join(dir, key + '.json');
  const isNew = !existsSync(path);
  const session = isNew ? begin(briefs, slots, buildId, qa ? 'e2e' : 'local-play', protocol.version) : JSON.parse(readFileSync(path, 'utf8'));
  const changed = command && !isNew && accept(session, command, catalog);
  const payload = present(session, catalog, briefs);
  if (changed || isNew) save(path, session);
  if (!saved) res.setHeader('Set-Cookie', `${cookie}=${key}; Max-Age=2592000; SameSite=Strict; HttpOnly; Path=/`);
  res.writeHead(command && !changed ? 409 : 200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (req.headers.host !== `${host}:${port}`) return res.writeHead(403).end();
    if (req.method === 'GET' && assets.has(req.url)) {
      const [mime, text] = assets.get(req.url);
      return res.writeHead(200, { 'Content-Type': `${mime}; charset=utf-8` }).end(text);
    }
    if (req.url === '/api' && req.method === 'GET') return answer(req, res);
    if (req.url === '/api' && req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return res.writeHead(403).end();
      let data = '';
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 1024) return res.writeHead(413).end();
      }
      let command;
      try { command = JSON.parse(data); } catch { return res.writeHead(400).end(); }
      if (!command || typeof command !== 'object') return res.writeHead(400).end();
      return answer(req, res, command);
    }
    res.writeHead(404).end();
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end();
  }
}).listen(port, host, () => console.log(`Playoffs ${buildId} at ${origin}/`));
