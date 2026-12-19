import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyDouyinPackage } from '../../../packages/plugin-douyin/src/build/index.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(scriptDir, '..', 'dist-douyin');

const res = verifyDouyinPackage({ outDir });
if (!res.ok) {
  for (const err of res.errors) {
    console.error(`[verify-douyin] ${err}`);
  }
  process.exit(1);
}

console.log(
  `[verify-douyin] OK: ${(res.totalBytes / 1024).toFixed(1)} KB / ${(res.maxBytes / 1024).toFixed(0)} KB, all required Douyin APIs present.`,
);
