// Local-only studio. Only command-line arguments select files, including for selection previews.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs, promisify } from 'node:util';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';

const dir = import.meta.dirname;
const source = resolve(dir, '../pixel-b');
const python = process.platform === 'win32' ? 'python' : 'python3';
const { values } = parseArgs({ options: {
  clock: { type:'boolean' }, model: { type:'string' }, recipe: { type:'string' }, review: { type:'string' },
  environment: { type:'string', multiple:true }, port: { type:'string', default:'5198' },
} });
if (values.clock && values.model) throw new Error('Choose --clock or --model, not both');
const model = resolve(values.model ?? join(source, values.clock ? 'clock.glb' : 'shop.glb'));
const recipe = resolve(values.recipe ?? join(dirname(model), basename(model, extname(model)) + '.json'));
const modelKey = createHash('sha256').update(JSON.stringify([model, recipe])).digest('hex').slice(0, 16);
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Expected --port between 1 and 65535');
const origin = `http://127.0.0.1:${port}`;
const assets = new Map();
const signature = Buffer.from('89504e470d0a1a0a', 'hex');
// Only the environment-v1 layers are eligible, even if an invalid manifest lists other files.
const layer = /^(?:surface|sun|(?:rain|after|night)(?:-[1-3])?|pool-(?:sun|rain|after|night|bed|lamps|glass|waves)|vegetation(?:-bare|-shade)?)$/;

// Only the command line registers readers. Publish a complete directory atomically, with a
// versioned URL so concurrent reloads can never mix images from two exports.
const readers = new Map();
const snapshots = new Map();

// The export ledger stays on the server. Compare only buffers already selected by
// the fixed scene roster, never resolve filenames supplied by the ledger.
function boundHints(path, metadata, registered) {
  if (metadata.lightHints?.revision !== metadata.revision) return false;
  const file = join(dirname(path), 'export.json');
  if (!lstatSync(file, { throwIfNoEntry:false })?.isFile()) return false;
  let ledger;
  try { ledger = JSON.parse(readFileSync(file, 'utf8')); }
  catch (error) {
    if (error instanceof SyntaxError || error.code === 'ENOENT') return false;
    throw error;
  }
  if (ledger?.revision !== metadata.revision) return false;
  for (const [name, [, bytes]] of registered) {
    if (ledger.files?.[name] !== createHash('sha256').update(bytes).digest('hex')) return false;
  }
  return true;
}
function registerScene(path, index) {
  const prefix = `/environment/${index}/`;
  const previous = snapshots.get(index);
  const next = new Map();
  const hash = createHash('sha256');
  function read(name, optional = false) {
    const file = name === 'scene.json' ? path : join(dirname(path), name);
    const stat = lstatSync(file, { throwIfNoEntry:false });
    if (!stat && optional) return;
    if (!stat?.isFile()) throw new Error(`Expected a regular file: ${file}`);
    const png = name.endsWith('.png');
    const bytes = readFileSync(file);
    if (png && !bytes.subarray(0, signature.length).equals(signature)) throw new Error(`Expected a PNG: ${file}`);
    const old = previous?.files.get(name);
    const asset = old?.[1].equals(bytes) ? old : [png ? 'image/png' : 'application/json', bytes];
    next.set(name, asset);
    hash.update(`${name}:${bytes.length}:`).update(bytes);
    return bytes;
  }
  const json = read('scene.json');
  const { kind, title, files } = JSON.parse(json);
  if (kind !== 'pixel-b/environment-v1' || typeof title !== 'string' || !files || typeof files !== 'object' || Array.isArray(files)) {
    throw new Error(`Expected a Pixel B environment scene: ${path}`);
  }
  for (const [stem, name] of Object.entries(files)) {
    if (!layer.test(stem) || name !== `${stem}.png`) throw new Error(`Invalid image name in ${path}`);
    read(name);
  }
  const editor = read('editor.json', true);
  let hints = false;
  if (editor) {
    const metadata = JSON.parse(editor);
    if (metadata?.kind !== 'pixel-b/environment-editor-v1') throw new Error(`Invalid environment editor for ${path}`);
    read('owners.png');
    if (metadata.targets) read('targets.png');
    hints = boundHints(path, metadata, next);
    hash.update(hints ? 'bound' : 'unbound');
    if (metadata.difference) {
      read('changes.png');
      if (metadata.difference.direct !== undefined) {
        read('direct.png');
        read('related.png');
      }
    }
  }
  const version = prefix + hash.digest('hex') + '/';
  if (previous?.version === version) return previous.entry;
  const key = createHash('sha256').update(resolve(path)).update(json).digest('hex').slice(0, 16);
  const entry = { url:version + 'scene.json', title, key:values.environment ? key : 'bridge', editor:!!editor, hints };
  if (previous) for (const name of previous.files.keys()) {
    assets.delete(previous.version + name);
    assets.delete(prefix + name);
  }
  for (const [name, asset] of next) {
    assets.set(prefix + name, asset);
    assets.set(version + name, asset);
  }
  snapshots.set(index, { version, files:next, entry });
  return entry;
}

const scenes = values.environment?.map((path, index) => {
  const load = () => registerScene(path, index);
  readers.set(`/environment/${index}/latest`, load);
  return load();
}) ?? [{ title:'桥头示例' }];
let sample;
async function generateSample() {
  const temp = await mkdtemp(join(tmpdir(), 'pixel-studio-'));
  try {
    const out = join(temp, 'bridge');
    await promisify(execFile)(python, ['-B', join(source, 'render.py'), '--environment', 'bridge', '--out', out], { windowsHide:true });
    return registerScene(join(out, 'scene.json'), 0);
  } finally {
    await rm(temp, { recursive:true, force:true });
  }
}
if (!values.environment) readers.set('/environment/0/latest', () => sample ??= generateSample());
const bundle = await build({
  entryPoints: [join(dir, 'studio.js')], write: false, bundle: true, format: 'esm', target: 'es2022',
  alias: discoverWorkspaceAliases(resolve(dir, '../../..')),
  define: { STUDIO_MODEL: JSON.stringify({
    key:modelKey, name:values.model ? basename(model) : values.clock ? '铜摆钟表铺' : '月叶书店',
    review:!!values.review, scenes, sample:!values.environment,
  }) },
});
assets.set('/', ['text/html', readFileSync(join(dir, 'index.html'))]);
assets.set('/studio.js', ['text/javascript', bundle.outputFiles[0].contents]);
assets.set('/studio.css', ['text/css', readFileSync(join(dir, 'studio.css'))]);

if (values.review) assets.set('/review', ['application/json', readFileSync(values.review)]);

let worker;
const pending = [];
function startWorker() {
  const child = spawn(python, [join(source, 'preview.py'), model, recipe], {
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
  if (request.method === 'GET') {
    if (request.url.startsWith('/environment/')) {
      const site = request.headers['sec-fetch-site'];
      if ((site && !['same-origin','none'].includes(site)) || (request.headers.origin && request.headers.origin !== origin)) {
        return response.writeHead(403).end();
      }
      const load = readers.get(request.url);
      if (load || (!values.environment && request.url === '/environment/0/scene.json')) {
        try {
          const entry = await (load ?? readers.get('/environment/0/latest'))();
          if (load) return response.writeHead(200, { 'Content-Type':'application/json; charset=utf-8' }).end(JSON.stringify(entry));
        } catch (error) {
          sample = undefined;
          console.error(error);
          return response.writeHead(500).end();
        }
      }
    }
    const asset = assets.get(request.url);
    if (!asset) return response.writeHead(404).end();
    response.setHeader('Content-Type', asset[0] === 'image/png' ? asset[0] : asset[0] + '; charset=utf-8');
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
server.listen(port, '127.0.0.1', () => console.log(`像素调色台  ${origin}/   动态场景  ${origin}/#environment   Pixel World  ${origin}/#world`));
