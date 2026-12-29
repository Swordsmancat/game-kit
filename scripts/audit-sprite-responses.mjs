import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

// A reviewed name is a relative file path, never a URL or a basename pattern.
function readCandidates(path, base) {
  const review = JSON.parse(readFileSync(path, 'utf8'));
  if (review?.format !== 'game-kit/sprite-review/1' || review.kind !== 'offline' ||
      !Array.isArray(review.items) || !review.items.length || review.failed?.length ||
      (review.declared !== undefined && review.declared !== review.items.length)) {
    throw new Error(`Expected a complete, nonempty offline sprite review: ${path}`);
  }
  const targets = new Map();
  for (const item of review.items) {
    const { name, sha256 } = item ?? {};
    if (typeof name !== 'string' || !/\.png$/i.test(name) || /[\\:\0]/.test(name) ||
        name.split('/').some(part => !part || part === '.' || part === '..') ||
        typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new Error(`Invalid sprite name or SHA-256 in ${path}: ${name}`);
    }
    const url = new URL(name.split('/').map(encodeURIComponent).join('/'), base).href;
    if (targets.has(name)) throw new Error(`Duplicate sprite in ${path}: ${name}`);
    targets.set(name, { name, url, sha256, observedSha256: [] });
  }
  return { targets, scope: review.scope };
}

function previewBytes(path, targets, base, url) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.origin !== new URL(url).origin ||
      !['http:', 'https:'].includes(base.protocol)) {
    throw new Error('--sprite-preview requires a same-origin loopback game and sprite base');
  }
  const root = realpathSync(dirname(path)) + sep + 'sprites';
  const bytes = new Map();
  for (const { name, sha256 } of targets.values()) {
    const file = realpathSync(resolve(root, name));
    if (!file.startsWith(root + sep)) throw new Error(`Preview sprite outside review: ${name}`);
    const data = readFileSync(file);
    if (createHash('sha256').update(data).digest('hex') !== sha256) throw new Error(`Preview sprite changed: ${name}`);
    bytes.set(name, data);
  }
  return bytes;
}

export function spriteResponseAudit({ url, spriteReview, spriteBase = './sprites/', spritePreview = false }) {
  const path = resolve(spriteReview);
  const base = new URL(spriteBase, url);
  if (!spriteBase || base.search || base.hash) throw new Error('--sprite-base must be a URL directory without query or fragment');
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const { targets, scope } = readCandidates(path, base);
  const pending = [];
  const preview = spritePreview ? previewBytes(path, targets, base, url) : null;

  async function measure(request, item) {
    try {
      const response = await request.response();
      if (!response?.ok()) return;
      const sha256 = createHash('sha256').update(await response.body()).digest('hex');
      if (!item.observedSha256.includes(sha256)) item.observedSha256.push(sha256);
    } catch (error) {
      item.error = error.message;
    }
  }

  function target(request) {
    if (request.method() !== 'GET' || !request.url().startsWith(base.href)) return;
    let name = request.url().slice(base.href.length).split(/[?#]/, 1)[0];
    if (name.includes('%')) {
      // Decoding a slash would turn a different URL into a nested candidate.
      if (/%2f/i.test(name)) return;
      try {
        name = decodeURIComponent(name);
      } catch {
        return; // Invalid percent encoding cannot identify a reviewed file.
      }
    }
    return targets.get(name);
  }
  // Observe only completed transfers. Never fetch missing assets or read unrelated bodies.
  function onFinished(request) {
    const item = target(request);
    if (item) pending.push(measure(request, item));
  }
  async function start(page) {
    page.on('requestfinished', onFinished);
    if (preview) await page.route(u => u.href.startsWith(base.href), route => {
      const item = target(route.request());
      if (!item || route.request().frame() !== page.mainFrame() || new URL(page.url()).origin !== base.origin) {
        return route.continue();
      }
      return route.fulfill({ contentType: 'image/png', body: preview.get(item.name) });
    });
  }
  async function finish(page) {
    page.off('requestfinished', onFinished);
    await Promise.all(pending);
    const items = [...targets.values()];
    for (const item of items) {
      const hashes = item.observedSha256;
      item.status = hashes.some(hash => hash !== item.sha256) ? 'mismatched'
        : hashes.length && !item.error ? 'matched' : 'missing';
    }
    return { path, base: base.href, scope, items, source: preview ? 'local-preview' : 'served' };
  }
  return { start, finish, urls: new Map([...targets.values()].map(i => [i.name, i.url])) };
}
