import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDouyinBootSmoke } from '../../../packages/plugin-douyin/src/build/index.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const bundlePath = path.resolve(scriptDir, '..', 'dist-douyin', 'game.js');

if (!fs.existsSync(bundlePath)) {
  console.error(`[test-douyin-boot] Missing ${bundlePath}; run npm run build:douyin first.`);
  process.exit(1);
}

const audioMode = process.argv.includes('--audio=oscillator') ? 'oscillator' : 'buffer';
const report = await runDouyinBootSmoke({
  bundlePath,
  audioMode,
  bootWaitMs: 180,
  // Tap the primary "Play Round" button in CSS screen coordinates
  taps: [{ x: 196, y: 430, waitMs: 120 }],
  settleWaitMs: 120,
});

const detail = report.problems.length > 0 ? '\n' + report.problems.join('\n') : '';
assert.equal(report.bootOk, true, 'Douyin bundle threw during bare-VM boot' + detail);
assert.deepEqual(report.problems, [], 'Douyin bundle logged errors/warnings/modals in bare VM' + detail);
assert.equal(report.touchHandlersRegistered, true, 'Touch handlers were not registered');
assert.equal(report.gl.onScreenContexts, 1, 'Expected exactly 1 on-screen WebGL context');
assert.ok(report.storageKeysWritten > 0, 'Expected save state to be persisted to tt storage');
assert.ok(report.logs.some((l) => l.includes('[viewport]')), 'Expected [viewport] diagnostic log');

console.log(
  `[test-douyin-boot] Passed (${audioMode}): ${report.gl.drawCalls} drawCalls, ${report.storageKeysWritten} storage key(s), ${report.audio.oscillatorStarts + report.audio.bufferStarts} sound(s).`,
);
