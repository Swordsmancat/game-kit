import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_DOUYIN_MAX_BYTES = 4 * 1024 * 1024;

export const DEFAULT_DOUYIN_REQUIRED_FILES = [
  'game.js',
  'game.json',
  'project.config.json',
];

export const DEFAULT_DOUYIN_REQUIRED_TOKENS = [
  'onShow',
  'checkScene',
  'navigateToScene',
  'createRewardedVideoAd',
  'shareAppMessage',
  'getGameRecorderManager',
  'login',
  'setImRankData',
  'getImRankList',
];

function sumDirectoryBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += sumDirectoryBytes(full);
    } else if (entry.isFile()) {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

/**
 * Statically verifies a built Douyin Mini Game package directory:
 * required artifacts exist, JSON manifests parse, total size is within 4 MiB,
 * and required Douyin platform API tokens are present in `game.js`.
 */
export function verifyDouyinPackage(options) {
  const maxBytes = options.maxBytes ?? DEFAULT_DOUYIN_MAX_BYTES;
  const requiredFiles = options.requiredFiles ?? DEFAULT_DOUYIN_REQUIRED_FILES;
  const jsonFiles = options.jsonFiles ?? ['game.json', 'project.config.json'];
  const requiredTokens = options.requiredTokens ?? DEFAULT_DOUYIN_REQUIRED_TOKENS;

  const missingFiles = [];
  const invalidJsonFiles = [];
  const missingTokens = [];
  const errors = [];

  for (const rel of requiredFiles) {
    const full = path.join(options.outDir, rel);
    if (!fs.existsSync(full)) {
      missingFiles.push(rel);
      errors.push(`Missing required artifact: ${rel}`);
    }
  }

  for (const rel of jsonFiles) {
    const full = path.join(options.outDir, rel);
    if (!fs.existsSync(full)) continue;
    try {
      JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (err) {
      invalidJsonFiles.push(rel);
      errors.push(`Invalid JSON in ${rel}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const totalBytes = sumDirectoryBytes(options.outDir);
  if (totalBytes > maxBytes) {
    errors.push(`Package size ${(totalBytes / 1024).toFixed(1)} KB exceeds limit ${(maxBytes / 1024).toFixed(1)} KB`);
  }

  const bundlePath = path.join(options.outDir, 'game.js');
  if (requiredTokens.length > 0 && fs.existsSync(bundlePath)) {
    const bundle = fs.readFileSync(bundlePath, 'utf8');
    for (const token of requiredTokens) {
      if (!bundle.includes(token)) {
        missingTokens.push(token);
      }
    }
    if (missingTokens.length > 0) {
      errors.push(`Missing required Douyin API tokens in game.js: ${missingTokens.join(', ')}`);
    }
  }

  return {
    ok: errors.length === 0,
    totalBytes,
    maxBytes,
    missingFiles,
    invalidJsonFiles,
    missingTokens,
    errors,
  };
}
