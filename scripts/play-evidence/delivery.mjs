import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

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

function sourceFile(root, config, pathname) {
  const name = decodeURIComponent(pathname.slice(config.base.length)) || 'index.html';
  if (name.startsWith('@fs/')) {
    const file = name.slice(4);
    return localFile(root, isAbsolute(file) ? file : `/${file}`);
  }
  const publicFile = config.publicDir && join(config.publicDir, name);
  return localFile(root, publicFile && existsSync(publicFile) ? publicFile : join(config.root, name));
}

// Start before navigation. Read completed responses from this context only, without issuing a second GET.
export function observeDelivery(context, server) {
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
    const file = sourceFile(workspace, config, pathname);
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

export function checkDelivery(delivery, summary = summarizeDelivery(delivery)) {
  if (!delivery) return summary;
  const changed = [];
  let unknown = Boolean(summary.unresolved || !summary.files);
  for (const { path, sourceSha256 } of delivery.resources) {
    try {
      const current = localFile(workspace, resolve(workspace, path));
      if (!current || current.path !== path) unknown = true;
      else if (current.sourceSha256 !== sourceSha256) changed.push(path);
    } catch { unknown = true; } // Unreadable local sources cannot attest to today's build.
  }
  return { ...summary, current: changed.length ? 'changed' : unknown ? 'unverified' : 'unchanged', changed };
}

export function compareDelivery(a, b) {
  const left = checkDelivery(a);
  const right = summarizeDelivery(b);
  const same = left.sha256 && left.sha256 === right.sha256;
  const current = [left, same ? left : checkDelivery(b, right)];
  const changed = [];
  if (!same && a && b) {
    const before = new Map(a.resources.map(file => [file.path, file]));
    for (const file of b.resources) {
      const other = before.get(file.path);
      if (other && (other.sourceSha256 !== file.sourceSha256 || other.responses.join() !== file.responses.join())) changed.push(file.path);
    }
  }
  const recorded = changed.length ? 'changed' : same && left.files && !left.unresolved ? 'same' : 'unverified';
  const status = changed.length || current.some(item => item.current === 'changed') ? 'changed' :
    recorded === 'same' && current.every(item => item.current === 'unchanged') ? 'same' : 'unverified';
  return { status, recorded, changed, current, release: 'unverified' };
}
