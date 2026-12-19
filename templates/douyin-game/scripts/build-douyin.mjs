import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';
import { createDouyinBundleOptions } from '../../../packages/plugin-douyin/src/build/index.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(root, '../..');
const outDir = path.join(root, 'dist-douyin');
const templateDir = path.join(root, 'douyin-template');
const publicAssetsDir = path.join(root, 'public', 'assets');

// Empty contents without removing `dist-douyin` itself (avoids EBUSY when Douyin DevTools holds the folder open).
fs.mkdirSync(outDir, { recursive: true });
for (const entry of fs.readdirSync(outDir)) {
  fs.rmSync(path.join(outDir, entry), { recursive: true, force: true });
}

const aliases = discoverWorkspaceAliases(repoRoot);
await build(
  createDouyinBundleOptions({
    entryPoint: path.join(root, 'src', 'main-douyin.ts'),
    outfile: path.join(outDir, 'game.js'),
    alias: aliases,
  }),
);

for (const file of ['game.json', 'project.config.json']) {
  fs.copyFileSync(path.join(templateDir, file), path.join(outDir, file));
}

if (fs.existsSync(publicAssetsDir)) {
  fs.cpSync(publicAssetsDir, path.join(outDir, 'assets'), { recursive: true });
}

const stat = fs.statSync(path.join(outDir, 'game.js'));
console.log(`[build-douyin] dist-douyin/game.js built: ${(stat.size / 1024).toFixed(1)} KB`);
