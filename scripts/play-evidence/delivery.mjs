import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';

const workspace = realpathSync(resolve(import.meta.dirname, '../..'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = /^[a-f0-9]{64}$/;

// Persist only normal workspace files. Never store a request URL, header, response text or absolute path.
function safePath(path) {
  return typeof path === 'string' && !isAbsolute(path) && !/[?#:\\%\x00-\x1f]/.test(path) &&
    path.split('/').every(part => part && (!part.startsWith('.') || part === '.vite')) &&
    !/\.(?:key|pem|pfx|p12|env|crt)$/i.test(path);
}

function localFile(root, file) {
  const path = relative(root, file).split(sep).join('/');
  if (!safePath(path)) return;
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return;
  const resolved = realpathSync(file);
  if (relative(file, resolved)) return;
  return { path, sourceSha256: hash(readFileSync(resolved)) };
}

// Vite 8 loads its own env helper via /@fs/ even for a project on a different
// drive. Bind only this exact transport file, not arbitrary cross-root imports.
function viteEnv() {
  const pkg = createRequire(import.meta.url).resolve('vite/package.json');
  const file = resolve(pkg, '../dist/client/env.mjs');
  return { path: '@vite/env', sourceSha256: hash(readFileSync(file)), file };
}

function sourceFile(root, config, pathname) {
  const name = decodeURIComponent(pathname.slice(config.base.length)) || 'index.html';
  if (name.startsWith('@fs/')) {
    const raw = name.slice(4);
    const file = isAbsolute(raw) ? raw : `/${raw}`;
    if (raw.endsWith('/dist/client/env.mjs')) {
      const env = viteEnv();
      if (!relative(env.file, file)) return { path: env.path, sourceSha256: env.sourceSha256 };
    }
    return localFile(root, file);
  }
  const publicFile = config.publicDir && join(config.publicDir, name);
  return localFile(root, publicFile && existsSync(publicFile) ? publicFile : join(config.root, name));
}

// Start before navigation. Read completed responses from this context only, without issuing a second GET.
export function observeDelivery(context, server, root = workspace) {
  const { origin } = new URL(server.resolvedUrls.local[0]);
  const { config } = server;
  const pending = new Map();
  const files = new Map();
  const reads = [];
  let unresolved = 0;
  function start(request) {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (url.origin !== origin || !url.pathname.startsWith(config.base) || request.method() !== 'GET') {
      unresolved++;
      return;
    }
    // The injected HMR client carries a different WebSocket token on each server start.
    if (['@vite/client', '@vite/env'].includes(url.pathname.slice(config.base.length))) return;
    pending.set(request, url.pathname);
  }
  async function collect(request, pathname) {
    const response = await request.response();
    if (response.status() !== 200 || response.fromServiceWorker()) { unresolved++; return; }
    const file = sourceFile(root, config, pathname);
    if (!file) { unresolved++; return; }
    const sha256 = hash(await response.body());
    const previous = files.get(file.path);
    if (previous && previous.sourceSha256 !== file.sourceSha256) unresolved++;
    if (!previous) files.set(file.path, { ...file, responses: new Set([sha256]) });
    else previous.responses.add(sha256);
  }
  function finish(request) {
    const pathname = pending.get(request);
    if (!pathname) return;
    pending.delete(request);
    // Playwright can lose a body on cancellation, and a source may disappear during capture.
    reads.push(collect(request, pathname).catch(() => { unresolved++; }));
  }
  context.on('request', start);
  context.on('requestfinished', finish);
  return async () => {
    context.off('request', start);
    context.off('requestfinished', finish);
    await Promise.all(reads);
    const resources = [...files.values()].map(file => ({ ...file, responses: [...file.responses].sort() }));
    resources.sort((a, b) => a.path < b.path ? -1 : 1);
    return { kind: 'vite-dev', unresolved: unresolved + pending.size, resources };
  };
}

export function summarizeDelivery(delivery) {
  if (!delivery) return { kind: 'unknown', current: 'unverified' };
  const { kind, resources, unresolved } = delivery;
  if (kind !== 'vite-dev' || !Number.isSafeInteger(unresolved) || unresolved < 0 || !Array.isArray(resources) ||
      resources.some(({ path, sourceSha256, responses }, i) => !safePath(path) ||
        (i && path <= resources[i - 1].path) || !digest.test(sourceSha256) || !Array.isArray(responses) ||
        !responses.length || responses.some(value => !digest.test(value)))) throw new Error('无效的实机资源记录');
  return { kind, sha256: hash(JSON.stringify(delivery)), files: resources.length, unresolved };
}

export function checkDelivery(delivery, root = workspace, summary = summarizeDelivery(delivery)) {
  if (!delivery) return summary;
  const changed = [], missing = [];
  for (const { path, sourceSha256 } of delivery.resources) {
    try {
      const current = path === '@vite/env' ? viteEnv() : localFile(root, resolve(root, path));
      if (!current || current.path !== path) missing.push(path);
      else if (current.sourceSha256 !== sourceSha256) changed.push(path);
    } catch { missing.push(path); }
  }
  const unknown = missing.length || summary.unresolved || !summary.files;
  return { ...summary, current: changed.length ? 'changed' : unknown ? 'unverified' : 'unchanged', changed, missing };
}

export function compareDelivery(a, b, rootA = workspace, rootB = rootA) {
  const left = checkDelivery(a, rootA);
  const right = summarizeDelivery(b);
  const same = left.sha256 && left.sha256 === right.sha256;
  const current = [left, same && rootA === rootB ? left : checkDelivery(b, rootB, right)];
  const changed = [], sourceChanged = [], responseChanged = [], onlyA = [], onlyB = [];
  if (!same) {
    const before = new Map(a?.resources.map(file => [file.path, file]));
    for (const file of b?.resources ?? []) {
      const other = before.get(file.path);
      if (!other) { onlyB.push(file.path); continue; }
      before.delete(file.path);
      const disk = other.sourceSha256 !== file.sourceSha256;
      const response = other.responses.join() !== file.responses.join();
      if (disk) sourceChanged.push(file.path);
      if (response) responseChanged.push(file.path);
      if (disk || response) changed.push(file.path);
    }
    for (const path of before.keys()) onlyA.push(path);
  }
  const recorded = changed.length ? 'changed' : same && left.files && !left.unresolved ? 'same' : 'unverified';
  const status = changed.length || current.some(item => item.current === 'changed') ? 'changed' :
    recorded === 'same' && current.every(item => item.current === 'unchanged') ? 'same' : 'unverified';
  return { status, recorded, changed, sourceChanged, responseChanged, onlyA, onlyB, current, release: 'unverified' };
}
