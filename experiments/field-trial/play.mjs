import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { panel, openPanel } from './trial.mjs';

const host = '127.0.0.1';
const assets = new Map([
  ['/', 'text/html', 'play.html'],
  ['/play.js', 'text/javascript', 'play.js'],
  ['/play.css', 'text/css', 'play.css'],
  ['/mark.svg', 'image/svg+xml', '../ablation/mark.svg'],
].map(([url, type, file]) => [url, { type, bytes: readFileSync(join(import.meta.dirname, file)) }]));

export function serve(dir, port, expectedProtocol) {
  const { current, games, apply } = openPanel(dir, expectedProtocol);
  current();
  const server = createServer(async (req, res) => {
    const address = `${host}:${server.address().port}`;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'");
    function send(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    }
    if (req.headers.host !== address) return res.writeHead(403).end();
    if (req.method === 'GET' && assets.has(req.url)) {
      const { type, bytes } = assets.get(req.url);
      return res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(bytes);
    }
    if (req.method === 'GET' && games.has(req.url)) {
      res.setHeader('Content-Security-Policy', "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; frame-ancestors 'self'; base-uri 'none'");
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(games.get(req.url));
    }
    if (req.url !== '/answer') return res.writeHead(404).end();
    try {
      if (req.method === 'GET') return send(200, current());
      if (req.method !== 'POST' || req.headers.origin !== `http://${address}` || req.headers['content-type'] !== 'application/json') {
        return res.writeHead(403).end();
      }
      let data = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 8192) return res.writeHead(413).end();
      }
      const result = apply(JSON.parse(data));
      if (!result) return send(409, { error: '答卷已变化或已锁定，请刷新页面。' });
      send(200, result);
    } catch {
      send(400, { error: '未保存，请检查评价和本机答卷。' });
    }
  });
  return server.listen(port, host);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.argv[2] ?? 4236);
  const server = serve(panel, port);
  server.on('listening', () => console.log(`Blind play ready at http://${host}:${server.address().port}/`));
}
