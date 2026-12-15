/**
 * Regenerates `tsconfig.paths.json` from `packages/<pkg>/package.json` `exports`.
 * Run automatically after adding/renaming any package or subpath export:
 *
 *     npm run sync:paths
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverTsPaths } from './workspaceAliases.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const paths = discoverTsPaths(repoRoot, repoRoot);

const content = {
  compilerOptions: {
    paths,
  },
};

const outPath = resolve(repoRoot, 'tsconfig.paths.json');
writeFileSync(outPath, `${JSON.stringify(content, null, 2)}\n`, 'utf8');
console.log(`[sync:paths] Updated tsconfig.paths.json (${Object.keys(paths).length} entries).`);
