#!/usr/bin/env node
/**
 * Syncs MIT-licensed, media-free offline pixel-art authoring tools into `tools/asset-pipelines/vendor/`:
 *   1. `crsolver/claude-pxl` -> `tools/asset-pipelines/vendor/pxl/` (excludes `docs/gallery/` binary demos)
 *   2. `mankidev/codixel`    -> `tools/asset-pipelines/vendor/codixel/` (ONLY `core/pixel.js` + `LICENSE`; excludes 71MB `images/`)
 *
 * Compliance & repo-hygiene guarantees:
 * - Whitelist-only copies from pinned commit SHAs.
 * - Hard-fails if any gallery/images path, font/image/video extension, or file > 256 KB appears.
 * - Writes `UPSTREAM_PIN.json` in each vendor folder for full provenance traceability.
 *
 * Usage:
 *   node scripts/sync-pixel-tools.mjs                     # sync pinned SHAs (or latest main on first run)
 *   node scripts/sync-pixel-tools.mjs --latest            # resolve latest commit SHAs from GitHub main
 *   node scripts/sync-pixel-tools.mjs --only pxl|codixel  # sync one tool only
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_ROOT = join(REPO_ROOT, 'tools', 'asset-pipelines', 'vendor');

const FORBIDDEN_PATH_RE = /(?:^|\/)(?:images|docs\/gallery|out|_preview|\.github)(?:\/|$)/i;
const FORBIDDEN_EXTS = new Set([
  '.png',
  '.gif',
  '.jpg',
  '.jpeg',
  '.webp',
  '.mp4',
  '.webm',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
]);
const MAX_FILE_BYTES = 256 * 1024;

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

function parseArgs(argv) {
  const opts = { latest: false, only: null, pxlSha: null, codixelSha: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--latest') opts.latest = true;
    else if (a === '--only') opts.only = argv[++i] ?? null;
    else if (a === '--pxl-sha') opts.pxlSha = argv[++i] ?? null;
    else if (a === '--codixel-sha') opts.codixelSha = argv[++i] ?? null;
  }
  return opts;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'game-kit-sync-pixel-tools', Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}: ${await res.text()}`);
  return res.json();
}

async function resolveSha(repo, explicitSha, pinPath, forceLatest) {
  if (explicitSha) return explicitSha;
  if (!forceLatest && existsSync(pinPath)) {
    const pin = JSON.parse(readFileSync(pinPath, 'utf8'));
    if (typeof pin.commitSha === 'string' && /^[0-9a-f]{7,40}$/i.test(pin.commitSha)) {
      return pin.commitSha;
    }
  }
  const commit = await fetchJson(`https://api.github.com/repos/${repo}/commits/main`);
  if (!commit?.sha) throw new Error(`Unable to resolve latest commit SHA for ${repo}`);
  return String(commit.sha);
}

async function downloadTarball(repo, sha, workDir, tag) {
  const url = `https://codeload.github.com/${repo}/tar.gz/${sha}`;
  const tarPath = join(workDir, `${tag}-${sha.slice(0, 12)}.tar.gz`);
  const res = await fetch(url, { headers: { 'User-Agent': 'game-kit-sync-pixel-tools' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  writeFileSync(tarPath, Buffer.from(await res.arrayBuffer()));

  const extractDir = join(workDir, `extract-${tag}`);
  mkdirSync(extractDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarPath, '-C', extractDir], { stdio: 'inherit' });
  const entries = readdirSync(extractDir).filter((n) => statSync(join(extractDir, n)).isDirectory());
  if (entries.length !== 1) throw new Error(`Expected 1 root dir in ${tag} archive, got ${entries.length}`);
  return join(extractDir, entries[0]);
}

function collectFiles(dir, predicate = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...collectFiles(full, predicate));
    else if (e.isFile() && predicate(full)) out.push(full);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function copyChecked(srcRoot, relPath, dstRoot) {
  const posixRel = toPosix(relPath);
  if (FORBIDDEN_PATH_RE.test(posixRel)) {
    throw new Error(`Compliance violation: forbidden path "${posixRel}"`);
  }
  if (FORBIDDEN_EXTS.has(extname(posixRel).toLowerCase())) {
    throw new Error(`Compliance violation: forbidden binary/media asset "${posixRel}"`);
  }
  const src = join(srcRoot, relPath);
  if (!existsSync(src)) throw new Error(`Expected upstream file missing: ${relPath}`);
  const size = statSync(src).size;
  if (size > MAX_FILE_BYTES) {
    throw new Error(`Size limit violation: "${posixRel}" is ${size} bytes (max ${MAX_FILE_BYTES})`);
  }
  const dst = join(dstRoot, relPath);
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst);
}

function auditVendorDir(dir, requiredFiles) {
  const files = collectFiles(dir);
  let totalBytes = 0;
  for (const f of files) {
    const rel = toPosix(relative(dir, f));
    if (FORBIDDEN_PATH_RE.test(rel)) throw new Error(`Audit failed: forbidden path ${rel}`);
    if (FORBIDDEN_EXTS.has(extname(rel).toLowerCase())) throw new Error(`Audit failed: forbidden ext ${rel}`);
    const sz = statSync(f).size;
    if (sz > MAX_FILE_BYTES) throw new Error(`Audit failed: file too large ${rel} (${sz} bytes)`);
    totalBytes += sz;
  }
  for (const req of requiredFiles) {
    if (!existsSync(join(dir, req))) throw new Error(`Audit failed: missing required file ${req}`);
  }
  return { fileCount: files.length, totalBytes };
}

async function syncPxl(opts, workDir) {
  const repo = 'crsolver/claude-pxl';
  const dstDir = join(VENDOR_ROOT, 'pxl');
  const pinPath = join(dstDir, 'UPSTREAM_PIN.json');
  const sha = await resolveSha(repo, opts.pxlSha, pinPath, opts.latest);
  console.log(`[sync-pixel-tools] Fetching ${repo}@${sha.slice(0, 12)}...`);
  const srcRoot = await downloadTarball(repo, sha, workDir, 'pxl');
  const pkg = JSON.parse(readFileSync(join(srcRoot, 'package.json'), 'utf8'));

  rmSync(dstDir, { recursive: true, force: true });
  mkdirSync(dstDir, { recursive: true });

  const fixedFiles = [
    'LICENSE',
    'package.json',
    'bin/pxl.js',
    'scripts/build.js',
    'types/pxl.d.ts',
    'reference.md',
    'lighting.md',
    'examples/basics.px.js',
    'examples/normals.px.js',
  ];
  for (const rel of fixedFiles) copyChecked(srcRoot, rel, dstDir);

  for (const abs of collectFiles(join(srcRoot, 'src'), (p) => /\.(?:ts|html)$/.test(p))) {
    copyChecked(srcRoot, relative(srcRoot, abs), dstDir);
  }

  const { fileCount, totalBytes } = auditVendorDir(dstDir, ['LICENSE', 'bin/pxl.js', 'src/core/index.ts']);
  const pin = {
    repo,
    url: `https://github.com/${repo}`,
    version: String(pkg.version ?? '0.1.0'),
    commitSha: sha,
    syncedAt: new Date().toISOString(),
    license: 'MIT',
    excluded: ['docs/gallery/', 'test/', 'SKILL.md', 'examples/* (except basics & normals)'],
    fileCount,
    totalBytes,
  };
  writeFileSync(pinPath, `${JSON.stringify(pin, null, 2)}\n`, 'utf8');
  console.log(
    `[sync-pixel-tools] Synced pxl (${fileCount} files, ${(totalBytes / 1024).toFixed(1)} KB) from ${repo}@${sha.slice(0, 12)}.`,
  );
}

async function fetchRawFile(repo, sha, relPath) {
  const url = `https://raw.githubusercontent.com/${repo}/${sha}/${relPath}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'game-kit-sync-pixel-tools' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function syncCodixel(opts) {
  const repo = 'mankidev/codixel';
  const dstDir = join(VENDOR_ROOT, 'codixel');
  const pinPath = join(dstDir, 'UPSTREAM_PIN.json');
  const sha = await resolveSha(repo, opts.codixelSha, pinPath, opts.latest);
  console.log(`[sync-pixel-tools] Fetching MIT-clean files from ${repo}@${sha.slice(0, 12)} (skipping 71MB images/)...`);

  rmSync(dstDir, { recursive: true, force: true });
  mkdirSync(dstDir, { recursive: true });

  for (const rel of ['LICENSE', 'core/pixel.js']) {
    const buf = await fetchRawFile(repo, sha, rel);
    if (buf.length > MAX_FILE_BYTES) {
      throw new Error(`Size limit violation: "${rel}" is ${buf.length} bytes (max ${MAX_FILE_BYTES})`);
    }
    const dst = join(dstDir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, buf);
  }
  // Ensure Node treats `core/pixel.js` as CommonJS inside game-kit's `"type": "module"` repo.
  writeFileSync(
    join(dstDir, 'package.json'),
    `${JSON.stringify({ name: 'codixel-vendor-core', private: true, type: 'commonjs' }, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    join(dstDir, 'core', 'pixel.d.ts'),
    `declare const P: Record<string, any>;\nexport default P;\n`,
    'utf8',
  );

  const { fileCount, totalBytes } = auditVendorDir(dstDir, ['LICENSE', 'core/pixel.js']);
  const pin = {
    repo,
    url: `https://github.com/${repo}`,
    version: 'main',
    commitSha: sha,
    syncedAt: new Date().toISOString(),
    license: 'MIT',
    excluded: ['images/ (71MB demo media)', 'SKILL.md (distilled into .agents/skills/pixel-art/)'],
    fileCount,
    totalBytes,
  };
  writeFileSync(pinPath, `${JSON.stringify(pin, null, 2)}\n`, 'utf8');
  console.log(
    `[sync-pixel-tools] Synced codixel (${fileCount} files, ${(totalBytes / 1024).toFixed(1)} KB) from ${repo}@${sha.slice(0, 12)}.`,
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const workDir = join(tmpdir(), `gamekit-pixel-tools-${Date.now()}`);
  mkdirSync(workDir, { recursive: true });
  try {
    if (!opts.only || opts.only === 'pxl') await syncPxl(opts, workDir);
    if (!opts.only || opts.only === 'codixel') await syncCodixel(opts);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`[sync-pixel-tools] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
