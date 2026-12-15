import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Automatically scans `<repoRoot>/packages/<pkg>/package.json` `exports` and builds
 * an ordered Vite/Vitest `resolve.alias` map (longest subpath keys first so `./pure`
 * or `./preload` always matches before the root package specifier).
 */
export function discoverWorkspaceAliases(repoRoot) {
  const packagesDir = resolve(repoRoot, 'packages');
  if (!existsSync(packagesDir)) return {};

  const entries = [];
  for (const dirName of readdirSync(packagesDir)) {
    const pkgDir = join(packagesDir, dirName);
    const pkgJsonPath = join(pkgDir, 'package.json');
    if (!existsSync(pkgJsonPath)) continue;

    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    if (typeof pkg.name !== 'string') continue;

    const exportsMap = pkg.exports && typeof pkg.exports === 'object' ? pkg.exports : { '.': './src/index.ts' };
    for (const [subpath, target] of Object.entries(exportsMap)) {
      const relTarget = typeof target === 'string' ? target : target?.default;
      if (typeof relTarget !== 'string') continue;
      const specifier = subpath === '.' ? pkg.name : `${pkg.name}/${subpath.replace(/^\.\//, '')}`;
      entries.push([specifier, resolve(pkgDir, relTarget)]);
    }
  }

  // Sort longest specifier first so subpath aliases match before package roots.
  entries.sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]));
  return Object.fromEntries(entries);
}

/** Builds a TypeScript `compilerOptions.paths` map relative to `baseDir` for all `packages/*` exports. */
export function discoverTsPaths(repoRoot, baseDir = repoRoot) {
  const aliases = discoverWorkspaceAliases(repoRoot);
  const baseAbs = resolve(baseDir);
  const paths = {};

  for (const [specifier, absTarget] of Object.entries(aliases)) {
    const targetForTs = absTarget.endsWith('.mjs') && existsSync(absTarget.replace(/\.mjs$/, '.d.ts'))
      ? absTarget.replace(/\.mjs$/, '.d.ts')
      : absTarget;
    const rel = relativePosix(baseAbs, targetForTs);
    paths[specifier] = [rel.startsWith('.') ? rel : `./${rel}`];
  }
  return paths;
}

function relativePosix(fromDir, toPath) {
  const fromParts = resolve(fromDir).replace(/\\/g, '/').split('/').filter(Boolean);
  const toParts = resolve(toPath).replace(/\\/g, '/').split('/').filter(Boolean);
  let common = 0;
  while (common < fromParts.length && common < toParts.length && fromParts[common].toLowerCase() === toParts[common].toLowerCase()) {
    common += 1;
  }
  const ups = Array(fromParts.length - common).fill('..');
  return [...ups, ...toParts.slice(common)].join('/');
}
