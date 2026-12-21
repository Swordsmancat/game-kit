import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const host = '127.0.0.1';
const root = import.meta.dirname;
const candidates = ['bridge', 'wave', 'shell'];
const labels = ['片段 A', '片段 B', '片段 C'];
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/fragment', ['fragment.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/landing.mjs', ['landing.mjs', 'text/javascript']],
  ['/core.mjs', ['core.mjs', 'text/javascript']],
  ['/protocol.json', ['protocol.json', 'application/json']],
]);
const sessions = new Map();

function shuffle(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function cookieValue(request) {
  const cookie = request.headers.cookie ?? '';
  const match = cookie.match(/(?:^|; )otterBlind=([^;]+)/);
  return match?.[1] ?? null;
}

function createSession() {
  const id = randomUUID();
  const order = shuffle(candidates);
  const session = { id, order, index: 0, answers: [], createdAt: new Date().toISOString() };
  sessions.set(id, session);
  return session;
}

function sessionFor(request, response) {
  const id = cookieValue(request);
  const existing = id ? sessions.get(id) : null;
  if (existing) return existing;
  const session = createSession();
  response.setHeader('Set-Cookie', `otterBlind=${session.id}; Path=/; SameSite=Strict`);
  return session;
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

function staticFile(response, pathname) {
  const file = files.get(pathname);
  if (!file) return false;
  const [name, type] = file;
  response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
  response.end(readFileSync(join(root, name)));
  return true;
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${host}`).pathname;
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; style-src 'self'; script-src 'self'");

  if (request.method === 'GET' && pathname === '/new') {
    const session = createSession();
    response.writeHead(302, { Location: '/', 'Set-Cookie': `otterBlind=${session.id}; Path=/; SameSite=Strict` });
    response.end();
    return;
  }
  const session = sessionFor(request, response);
  if (request.method === 'GET' && pathname === '/health') return json(response, 200, { ok: true });
  if (request.method === 'GET' && staticFile(response, pathname)) return;
  if (request.method === 'GET' && pathname === '/fragment-config') {
    if (session.index >= session.order.length) return json(response, 200, { ok: false, error: '本次盲测已完成。' });
    return json(response, 200, { ok: true, label: labels[session.index], kind: session.order[session.index], index: session.index, total: session.order.length });
  }
  if (request.method === 'GET' && pathname === '/export') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="otter-blind-answers.json"', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ study: 'otter-blind-1', session: session.id, order: session.order, answers: session.answers }, null, 2));
    return;
  }
  if (request.method === 'POST' && pathname === '/answer') {
    if (session.index >= session.order.length || request.headers['content-type'] !== 'application/json') return json(response, 400, { ok: false, error: '答卷状态无效。' });
    let body = '';
    request.setEncoding('utf8');
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 20000) return json(response, 413, { ok: false, error: '答卷过长。' });
    }
    try {
      const value = JSON.parse(body);
      const kind = session.order[session.index];
      session.answers.push({ label: labels[session.index], kind, ...value, savedAt: new Date().toISOString() });
      session.index += 1;
      return json(response, 200, { ok: true, complete: session.index === session.order.length });
    } catch {
      return json(response, 400, { ok: false, error: '答卷不是有效 JSON。' });
    }
  }
  response.writeHead(404).end();
});

const port = Number(process.argv[2] ?? 4292);
server.listen(port, host, () => console.log(`Otter blind test ready at http://${host}:${port}/`));
