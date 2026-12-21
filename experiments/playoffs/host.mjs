import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const folder = (build, qa) => resolve(import.meta.dirname, '../../test-results/playoffs', qa ? 'qa' : 'players', build);

export function readResponses(build, analyze) {
  const directory = folder(build, false);
  const results = [], excluded = {};
  for (const file of existsSync(directory) ? readdirSync(directory).sort() : []) {
    if (!file.endsWith('.json')) continue;
    let answer;
    try {
      answer = JSON.parse(readFileSync(join(directory, file), 'utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      excluded.unreadable = (excluded.unreadable ?? 0) + 1;
      continue;
    }
    const result = analyze(answer);
    if (result.excluded) excluded[result.excluded] = (excluded[result.excluded] ?? 0) + 1;
    else results.push(result);
  }
  return { results, excluded };
}

function save(path, session) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(session, null, 2) + '\n');
  renameSync(tmp, path);
}

export function serve({ assets, buildId, port: base, cookie: suffix, begin, accept, present, maxPayload = 1024 }) {
  const qa = process.argv.includes('--qa');
  const port = base + Number(qa);
  const host = '127.0.0.1';
  const origin = `http://${host}:${port}`;
  const dir = folder(buildId, qa);
  mkdirSync(dir, { recursive: true });
  const cookie = (qa ? 'test' : 'play') + suffix;
  const matchCookie = new RegExp(`(?:^|; )${cookie}=([a-f0-9]{32})(?:;|$)`);
  function answer(req, res, command) {
    const saved = req.headers.cookie?.match(matchCookie)?.[1];
    const key = saved ?? randomBytes(16).toString('hex');
    const path = join(dir, key + '.json');
    const isNew = !existsSync(path);
    const session = isNew ? begin(qa ? 'e2e' : 'local-play') : JSON.parse(readFileSync(path, 'utf8'));
    const changed = command && !isNew && accept(session, command);
    const payload = present(session);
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
        req.setEncoding('utf8');
        for await (const chunk of req) {
          data += chunk;
          if (data.length > maxPayload) return res.writeHead(413).end();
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
}
