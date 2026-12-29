// Local-only studio. Only command-line arguments select files, including for selection previews.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';

const dir = import.meta.dirname;
const source = resolve(dir, '../pixel-b');
const { values } = parseArgs({ options: { clock: { type:'boolean' }, model: { type: 'string' }, recipe: { type: 'string' }, review: { type:'string' }, port: { type: 'string', default: '5198' } } });
if (values.clock && values.model) throw new Error('Choose --clock or --model, not both');
const model = resolve(values.model ?? join(source, values.clock ? 'clock.glb' : 'shop.glb'));
const recipe = resolve(values.recipe ?? join(dirname(model), basename(model, extname(model)) + '.json'));
const modelKey = createHash('sha256').update(JSON.stringify([model, recipe])).digest('hex').slice(0, 16);
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Expected --port between 1 and 65535');
const origin = `http://127.0.0.1:${port}`;
const bundle = await build({
  entryPoints: [join(dir, 'studio.js')], write: false, bundle: true, format: 'esm', target: 'es2022',
  alias: discoverWorkspaceAliases(resolve(dir, '../../..')),
  define: { STUDIO_MODEL: JSON.stringify({ key: modelKey, name: values.model ? basename(model) : values.clock ? '铜摆钟表铺' : '月叶书店', review: !!values.review }) },
});
const assets = new Map([
  ['/', ['text/html', readFileSync(join(dir, 'index.html'))]],
  ['/studio.js', ['text/javascript', bundle.outputFiles[0].contents]],
  ['/studio.css', ['text/css', readFileSync(join(dir, 'studio.css'))]],
]);

if (values.review) assets.set('/review', ['application/json', readFileSync(values.review)]);

let worker;
const pending = [];
function startWorker() {
  const child = spawn(process.platform === 'win32' ? 'python' : 'python3', [join(source, 'preview.py'), model, recipe], {
    stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true,
  });
  child.on('error', console.error);
  child.stdin.on('error', error => { console.error(error); child.kill(); });
  createInterface({ input: child.stdout }).on('line', line => pending.shift().end(line));
  child.on('close', () => {
    worker = undefined;
    for (const response of pending.splice(0)) response.writeHead(500).end();
  });
  return child;
}

const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (`http://${request.headers.host}` !== origin) return response.writeHead(403).end();
  const asset = assets.get(request.url);
  if (request.method === 'GET' && asset) {
    response.setHeader('Content-Type', asset[0] + '; charset=utf-8');
    return response.end(asset[1]);
  }
  if (request.method !== 'POST' || request.url !== '/preview') return response.writeHead(404).end();
  if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') return response.writeHead(403).end();
  // Allow the 32 KiB look plus its preview envelope. Labels can span UTF-8 chunks.
  if (!(Number(request.headers['content-length']) <= 32768 + 256)) return response.writeHead(413).end();
  let body = '';
  try {
    request.setEncoding('utf8');
    for await (const chunk of request) body += chunk;
    body = JSON.stringify(JSON.parse(body));
  } catch {
    return response.writeHead(400).end();
  }
  if (pending.length >= 8) return response.writeHead(503).end();
  worker ??= startWorker();
  response.setHeader('Content-Type', 'application/json');
  pending.push(response);
  worker.stdin.write(body + '\n');
});
server.listen(port, '127.0.0.1', () => console.log(`像素调色台  ${origin}/   Pixel World  ${origin}/#world`));
