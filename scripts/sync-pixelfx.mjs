#!/usr/bin/env node
/**
 * Syncs the MIT-licensed subset of `patch-gg/pixelfx` into `packages/plugin-pixelfx/vendor/`
 * and regenerates typed catalog + tree-shakeable per-category TS barrels.
 *
 * Compliance guarantees:
 * - Whitelist-copies ONLY MIT-covered runtime, 244 effects, headless CLI tools, docs, LICENSE, and NOTICE.md.
 * - Explicitly EXCLUDES `gallery/` (including non-MIT `gallery/fonts/Patch Pixel`) and `.claude-plugin/`.
 * - Fails hard if any forbidden path or font extension appears in the synced output.
 *
 * Usage:
 *   node scripts/sync-pixelfx.mjs                     # sync pinned SHA (or latest main if --latest)
 *   node scripts/sync-pixelfx.mjs --latest            # resolve latest commit SHA from GitHub main
 *   node scripts/sync-pixelfx.mjs --sha <commit-sha>  # sync an explicit commit SHA
 *   node scripts/sync-pixelfx.mjs --from <local-dir>  # sync from a local checkout (offline)
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG_DIR = join(REPO_ROOT, 'packages', 'plugin-pixelfx');
const VENDOR_DIR = join(PKG_DIR, 'vendor');
const GENERATED_DIR = join(PKG_DIR, 'src', 'generated');
const PIN_PATH = join(VENDOR_DIR, 'UPSTREAM_PIN.json');
const UPSTREAM_REPO = 'patch-gg/pixelfx';

const ALLOWED_ROOT_FILES = ['LICENSE', 'NOTICE.md'];
const ALLOWED_DOCS_FILES = ['docs/AUTHORING.md', 'docs/CATALOG.md'];
const ALLOWED_TOOL_FILES = [
  'tools/act.mjs',
  'tools/check.mjs',
  'tools/compare.mjs',
  'tools/index.mjs',
  'tools/list.mjs',
  'tools/new.mjs',
  'tools/render.mjs',
  'tools/sheets.mjs',
  'tools/lib/fxlib.mjs',
  'tools/lib/png.mjs',
];
const FORBIDDEN_PATH_RE = /(?:^|\/)(?:gallery|\.claude-plugin|records|sheets)(?:\/|$)/i;
const FORBIDDEN_EXTS = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);

function parseArgs(argv) {
  const opts = { sha: null, from: null, latest: false, regenerate: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--latest') opts.latest = true;
    else if (a === '--regenerate') opts.regenerate = true;
    else if (a === '--sha') opts.sha = argv[++i] ?? null;
    else if (a === '--from') opts.from = argv[++i] ?? null;
  }
  return opts;
}

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

function kebabToCamel(str) {
  return str.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'game-kit-sync-pixelfx', Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}: ${await res.text()}`);
  }
  return res.json();
}

async function resolveCommitSha(opts) {
  if (opts.sha) return opts.sha;
  if (!opts.latest && existsSync(PIN_PATH)) {
    const pin = JSON.parse(readFileSync(PIN_PATH, 'utf8'));
    if (typeof pin.commitSha === 'string' && /^[0-9a-f]{7,40}$/i.test(pin.commitSha)) {
      return pin.commitSha;
    }
  }
  const commit = await fetchJson(`https://api.github.com/repos/${UPSTREAM_REPO}/commits/main`);
  if (!commit?.sha) throw new Error('Unable to resolve latest commit SHA from GitHub API.');
  return String(commit.sha);
}

async function downloadAndExtractTarball(sha, workDir) {
  const tarUrl = `https://codeload.github.com/${UPSTREAM_REPO}/tar.gz/${sha}`;
  const tarPath = join(workDir, `pixelfx-${sha.slice(0, 12)}.tar.gz`);
  const res = await fetch(tarUrl, { headers: { 'User-Agent': 'game-kit-sync-pixelfx' } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${tarUrl}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(tarPath, buf);

  const extractDir = join(workDir, 'extracted');
  mkdirSync(extractDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarPath, '-C', extractDir], { stdio: 'inherit' });

  const entries = readdirSync(extractDir).filter((name) => statSync(join(extractDir, name)).isDirectory());
  if (entries.length !== 1) {
    throw new Error(`Expected 1 root directory in extracted archive, found ${entries.length}`);
  }
  return join(extractDir, entries[0]);
}

function collectFilesRecursive(dir, predicate = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesRecursive(full, predicate));
    } else if (entry.isFile() && predicate(full)) {
      out.push(full);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function copyChecked(srcRoot, relPath, dstRoot) {
  const posixRel = toPosix(relPath);
  if (FORBIDDEN_PATH_RE.test(posixRel)) {
    throw new Error(`Compliance violation: attempted to copy forbidden path "${posixRel}"`);
  }
  if (FORBIDDEN_EXTS.has(extname(posixRel).toLowerCase())) {
    throw new Error(`Compliance violation: attempted to copy forbidden font asset "${posixRel}"`);
  }
  const src = join(srcRoot, relPath);
  if (!existsSync(src)) {
    throw new Error(`Expected upstream file missing: ${relPath}`);
  }
  const dst = join(dstRoot, relPath);
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst);
}

function assertVendorCompliance(vendorDir) {
  const files = collectFilesRecursive(vendorDir);
  for (const file of files) {
    const rel = toPosix(relative(vendorDir, file));
    if (FORBIDDEN_PATH_RE.test(rel)) {
      throw new Error(`Compliance audit failed: forbidden path present in vendor/: ${rel}`);
    }
    if (FORBIDDEN_EXTS.has(extname(rel).toLowerCase())) {
      throw new Error(`Compliance audit failed: font file present in vendor/: ${rel}`);
    }
  }
  for (const required of ['LICENSE', 'NOTICE.md', 'src/core/index.js']) {
    if (!existsSync(join(vendorDir, required))) {
      throw new Error(`Compliance audit failed: missing required file ${required}`);
    }
  }
  return files.length;
}

async function generateCatalogAndBarrels(vendorDir, pin) {
  const fxRoot = join(vendorDir, 'src', 'fx');
  const coreMod = await import(pathToFileURL(join(vendorDir, 'src', 'core', 'index.js')).href);
  const categoriesMod = await import(pathToFileURL(join(fxRoot, 'categories.js')).href);
  const categoryOrder = Array.isArray(categoriesMod.CATEGORIES) ? categoriesMod.CATEGORIES : [];

  const categoryDirs = readdirSync(fxRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => {
      const ia = categoryOrder.indexOf(a);
      const ib = categoryOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

  const catalogEntries = [];
  const byCategory = new Map();

  for (const category of categoryDirs) {
    const catDir = join(fxRoot, category);
    const files = readdirSync(catDir)
      .filter((name) => name.endsWith('.js') && !name.startsWith('_'))
      .sort((a, b) => a.localeCompare(b));

    const catItems = [];
    for (const file of files) {
      const slug = file.replace(/\.js$/, '');
      const id = `${category}/${slug}`;
      const modUrl = pathToFileURL(join(catDir, file)).href;
      const mod = await import(modUrl);
      const meta = mod.meta ?? {};
      const exportName = kebabToCamel(slug);
      let hasBackLayer = typeof mod.drawBack === 'function';
      if (!hasBackLayer && typeof mod.create === 'function') {
        const resolved = coreMod.resolveOptions(meta, {});
        const inst = mod.create(resolved);
        hasBackLayer = typeof inst?.drawBack === 'function';
      }
      const entry = {
        id,
        category,
        slug,
        exportName,
        name: String(meta.name ?? slug),
        desc: String(meta.desc ?? ''),
        tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
        size: Array.isArray(meta.size) && meta.size.length === 2 ? [Number(meta.size[0]), Number(meta.size[1])] : [64, 64],
        origin: Array.isArray(meta.origin) && meta.origin.length === 2 ? [Number(meta.origin[0]), Number(meta.origin[1])] : [32, 32],
        duration: Number(meta.duration ?? 1),
        loop: Boolean(meta.loop),
        fps: Number(meta.fps ?? 24),
        simulated: typeof mod.create === 'function',
        hasBackLayer,
        hasAct: Boolean(mod.act),
        hasActor: Boolean(meta.actor),
      };
      catalogEntries.push(entry);
      catItems.push(entry);

      // Generate sibling `.d.ts` so every workspace tsconfig resolves this JS module strictly.
      const dtsPath = join(catDir, `${slug}.d.ts`);
      writeFileSync(
        dtsPath,
        `import type { PixelfxModule } from '../../../../src/types';\nexport declare const meta: PixelfxModule['meta'];\nexport declare const act: PixelfxModule['act'];\nexport declare const draw: PixelfxModule['draw'];\nexport declare const drawBack: PixelfxModule['drawBack'];\nexport declare const create: PixelfxModule['create'];\n`,
        'utf8',
      );
    }
    byCategory.set(category, catItems);
  }

  // Generate sibling `vendor/src/core/index.d.ts` for strict TS7 resolution across all workspaces.
  writeFileSync(
    join(vendorDir, 'src', 'core', 'index.d.ts'),
    `import type {
  PixelfxColorRamp,
  PixelfxFrame,
  PixelfxInstance,
  PixelfxMeta,
  PixelfxModule,
  PixelfxPlayOptions,
} from '../../../src/types';

export declare const PAL: Readonly<Record<string, readonly string[]>>;
export declare const RAMP: Readonly<Record<string, readonly number[]>>;
export declare function createFrame(w: number, h: number, ox?: number, oy?: number): PixelfxFrame;
export declare function clearFrame(frame: PixelfxFrame): PixelfxFrame;
export declare function createFx(mod: PixelfxModule, options?: PixelfxPlayOptions): PixelfxInstance;
export declare function resolveOptions(
  meta: PixelfxMeta,
  options?: PixelfxPlayOptions,
): Record<string, unknown>;
export declare function composite(
  frame: PixelfxFrame,
  out: Uint8ClampedArray | Uint8Array,
  bg?: number | Uint32Array | null,
  lightK?: number,
): Uint8ClampedArray | Uint8Array;
export declare function actTiming(mod: PixelfxModule): {
  readonly windup: number;
  readonly recovery: number;
  readonly hits: readonly { readonly t: number; readonly freeze: number }[];
  readonly poses?: unknown;
} | null;
export declare function fit(ramp: PixelfxColorRamp, count: number): number[];
export declare function toHex(color: number): string;
export declare function hex(value: string | number): number;
export declare function rgb(r: number, g: number, b: number, a?: number): number;
export declare function luma(color: number): number;
`,
    'utf8',
  );

  rmSync(GENERATED_DIR, { recursive: true, force: true });
  const genFxDir = join(GENERATED_DIR, 'fx');
  mkdirSync(genFxDir, { recursive: true });

  // 1. Per-category tree-shakeable TS barrels (`export * as ...`)
  for (const [category, items] of byCategory) {
    const lines = [
      `// AUTO-GENERATED by scripts/sync-pixelfx.mjs from ${UPSTREAM_REPO}@${pin.commitSha.slice(0, 12)}. Do not edit by hand.`,
      `import type { PixelfxModule } from '../../types';`,
      '',
    ];
    for (const item of items) {
      lines.push(`import * as _${item.exportName} from '../../../vendor/src/fx/${category}/${item.slug}.js';`);
    }
    lines.push('');
    for (const item of items) {
      lines.push(`export const ${item.exportName}: PixelfxModule = _${item.exportName} as unknown as PixelfxModule;`);
    }
    lines.push('');
    writeFileSync(join(genFxDir, `${category}.ts`), lines.join('\n'), 'utf8');
  }

  // 2. Typed metadata catalog (zero effect runtime code imported)
  const categoryUnion = categoryDirs.map((c) => `'${c}'`).join(' | ');
  const idUnion = catalogEntries.map((e) => `'${e.id}'`).join('\n  | ');
  const catalogTs = `// AUTO-GENERATED by scripts/sync-pixelfx.mjs from ${UPSTREAM_REPO}@${pin.commitSha.slice(0, 12)}. Do not edit by hand.
import type { PixelfxCatalogEntry, PixelfxUpstreamPin } from '../types';

export type PixelfxCategory = ${categoryUnion};

export type PixelfxId =
  | ${idUnion};

export const PIXELFX_CATEGORIES: readonly PixelfxCategory[] = ${JSON.stringify(categoryDirs, null, 2)} as const;

export const PIXELFX_UPSTREAM_PIN: PixelfxUpstreamPin = ${JSON.stringify(pin, null, 2)} as const;

export const PIXELFX_CATALOG: readonly PixelfxCatalogEntry<PixelfxId, PixelfxCategory>[] = ${JSON.stringify(catalogEntries, null, 2)} as const;
`;
  writeFileSync(join(GENERATED_DIR, 'catalog.ts'), catalogTs, 'utf8');

  return { categoryDirs, effectCount: catalogEntries.length };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const workDir = join(tmpdir(), `gamekit-pixelfx-sync-${Date.now()}`);
  let srcRoot;
  let commitSha = opts.sha ?? 'local';

  try {
    if (opts.regenerate) {
      const fileCount = assertVendorCompliance(VENDOR_DIR);
      const pin = existsSync(PIN_PATH)
        ? JSON.parse(readFileSync(PIN_PATH, 'utf8'))
        : {
            repo: UPSTREAM_REPO,
            url: `https://github.com/${UPSTREAM_REPO}`,
            version: '0.3.1',
            commitSha: opts.sha ?? '5294518ce7c7',
            syncedAt: new Date().toISOString(),
            license: 'MIT',
            excluded: ['gallery/', 'gallery/fonts/', '.claude-plugin/', 'src/fx/index.js'],
            fileCount,
            effectCount: 0,
          };
      pin.fileCount = fileCount;
      const { categoryDirs, effectCount } = await generateCatalogAndBarrels(VENDOR_DIR, pin);
      pin.effectCount = effectCount;
      await generateCatalogAndBarrels(VENDOR_DIR, pin);
      writeFileSync(PIN_PATH, `${JSON.stringify(pin, null, 2)}\n`, 'utf8');
      console.log(
        `[sync-pixelfx] Regenerated ${effectCount} effects across ${categoryDirs.length} categories (${fileCount} MIT-clean files).`,
      );
      return;
    }

    if (opts.from) {
      srcRoot = resolve(opts.from);
      if (!existsSync(join(srcRoot, 'src', 'core', 'index.js'))) {
        throw new Error(`Invalid --from directory (missing src/core/index.js): ${srcRoot}`);
      }
      if (!opts.sha) {
        try {
          commitSha = execFileSync('git', ['-C', srcRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
        } catch {
          commitSha = 'local-untracked';
        }
      }
    } else {
      mkdirSync(workDir, { recursive: true });
      commitSha = await resolveCommitSha(opts);
      console.log(`[sync-pixelfx] Fetching ${UPSTREAM_REPO}@${commitSha.slice(0, 12)}...`);
      srcRoot = await downloadAndExtractTarball(commitSha, workDir);
    }

    const upstreamPkg = JSON.parse(readFileSync(join(srcRoot, 'package.json'), 'utf8'));

    // Replace vendor directory cleanly
    rmSync(VENDOR_DIR, { recursive: true, force: true });
    mkdirSync(VENDOR_DIR, { recursive: true });

    for (const rel of [...ALLOWED_ROOT_FILES, ...ALLOWED_DOCS_FILES, ...ALLOWED_TOOL_FILES]) {
      copyChecked(srcRoot, rel, VENDOR_DIR);
    }

    // Copy src/core/*.js
    for (const abs of collectFilesRecursive(join(srcRoot, 'src', 'core'), (p) => p.endsWith('.js'))) {
      copyChecked(srcRoot, relative(srcRoot, abs), VENDOR_DIR);
    }

    // Copy src/fx/**/*.js (skip src/fx/index.js to discourage accidental non-tree-shakeable full imports)
    for (const abs of collectFilesRecursive(join(srcRoot, 'src', 'fx'), (p) => p.endsWith('.js'))) {
      const rel = toPosix(relative(srcRoot, abs));
      if (rel === 'src/fx/index.js') continue;
      copyChecked(srcRoot, rel, VENDOR_DIR);
    }

    const fileCount = assertVendorCompliance(VENDOR_DIR);

    const pinBase = {
      repo: UPSTREAM_REPO,
      url: `https://github.com/${UPSTREAM_REPO}`,
      version: String(upstreamPkg.version ?? '0.0.0'),
      commitSha,
      syncedAt: new Date().toISOString(),
      license: 'MIT',
      excluded: ['gallery/', 'gallery/fonts/', '.claude-plugin/', 'src/fx/index.js'],
      fileCount,
      effectCount: 0,
    };

    const { categoryDirs, effectCount } = await generateCatalogAndBarrels(VENDOR_DIR, pinBase);
    pinBase.effectCount = effectCount;
    // Rewrite catalog.ts & UPSTREAM_PIN.json with final effectCount
    await generateCatalogAndBarrels(VENDOR_DIR, pinBase);
    writeFileSync(PIN_PATH, `${JSON.stringify(pinBase, null, 2)}\n`, 'utf8');

    console.log(
      `[sync-pixelfx] Synced ${effectCount} effects across ${categoryDirs.length} categories (${fileCount} MIT-clean files) from ${UPSTREAM_REPO}@${commitSha.slice(0, 12)}.`,
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`[sync-pixelfx] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
