import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { saveJson, sealRun } from '../scripts/play-evidence/evidence.mjs';
import { buildBlindMotionPacket, validateBlindMotionReview } from '../scripts/play-evidence/motionCritic.mjs';

// Minimal valid EBML WebM video with 6 video frames at 90, 200, 310, 420, 530, 640 ms and no audio track.
// Cluster base = 100ms, relative timestamps: -10, +100, +210, +320, +430, +540.
function makeSixFrameWebm() {
  const trackInfo = '1654ae6b88ae86d78101838101';
  const blocks = [-10, 100, 210, 320, 430, 540].map(rel => {
    const buf = Buffer.alloc(7);
    buf[0] = 0xa3; // SimpleBlock
    buf[1] = 0x85; // size = 5
    buf[2] = 0x81; // track 1
    buf.writeInt16BE(rel, 3);
    buf[5] = 0x80; // keyframe
    buf[6] = 0x00;
    return buf.toString('hex');
  }).join('');
  // Cluster payload = Timecode (e7 81 64 = 3 bytes) + 6 * 7 = 45 bytes -> 0x80 | 45 = 0xad
  const cluster = '1f43b675ad' + 'e78164' + blocks;
  // Segment payload size: 13 (Tracks) + 50 (Cluster) = 63 -> 0x80 | 63 = 0xbf
  return Buffer.from('18538067bf' + trackInfo + cluster, 'hex');
}

function createSealedRunDir() {
  const dir = mkdtempSync(join(tmpdir(), 'blind-motion-run-'));
  const start = {
    gameVersion: '1',
    contentVersion: 'c1',
    sceneId: 'secret-boss-arena',
    seed: 42,
    origin: 'gameplay',
    configHash: 'h1',
    initialState: { hp: 100 },
    steps: [],
    checkpoints: [],
  };
  saveJson(join(dir, 'start.json'), start);
  saveJson(join(dir, 'replay.json'), {
    ...start,
    steps: [{ input: { kind: 'cast_secret_overdrive_combo', target: 'boss_jaw' } }],
  });
  writeFileSync(join(dir, 'play.webm'), makeSixFrameWebm());
  saveJson(join(dir, 'timeline.json'), {
    durationMs: 700,
    device: { viewport: { width: 1280, height: 720 }, devicePixelRatio: 1 },
    peak: 0.42,
    audioPeaks: [0.01, 0.02, 0.08, 0.25, 0.42, 0.1, 0.01],
    inputs: [
      { ms: 120, type: 'pointerdown', x: 640, y: 360, target: 'btn-secret-overdrive-blast' },
      { ms: 180, type: 'pointerup', x: 640, y: 360, target: 'btn-secret-overdrive-blast' },
      { ms: 340, type: 'keydown', code: 'Space', target: 'canvas-secret' },
    ],
    observations: [{ ms: 190, throughStep: 1 }],
    script: [{ waitMs: 120, click: 'btn-secret-overdrive-blast' }],
  });
  sealRun(dir, { format: 1, game: 'secret-game-name', source: 'auto', recordedAt: '2026-12-22T00:00:00Z', errors: [] });
  return dir;
}

describe('blind motion-strip critic', () => {
  it('strips all game IDs, rule names, and DOM targets from the blind packet and viewer', () => {
    const runDir = createSealedRunDir();
    const outDir = mkdtempSync(join(tmpdir(), 'blind-motion-out-'));
    try {
      const { packet, packetPath, htmlPath } = buildBlindMotionPacket({ runDir, outDir, frameCount: 6, clipLabel: 'moment_1' });
      expect(packet.frameCount).toBe(6);
      expect(packet.sampleTimestampsMs).toEqual([90, 200, 310, 420, 530, 640]);
      expect(packet.neutralInputs).toEqual([
        { ms: 120, kind: 'pointer-down', normX: 0.5, normY: 0.5 },
        { ms: 180, kind: 'pointer-up', normX: 0.5, normY: 0.5 },
        { ms: 340, kind: 'key-down' },
      ]);
      expect(packet.audio.bursts.length).toBeGreaterThan(0);

      // Verify zero leakage of internal names in both packet JSON and standalone HTML
      const packetText = readFileSync(packetPath, 'utf8');
      const htmlText = readFileSync(htmlPath, 'utf8');
      for (const secret of ['secret-game-name', 'secret-boss-arena', 'cast_secret_overdrive_combo', 'btn-secret-overdrive-blast', 'boss_jaw']) {
        expect(packetText).not.toContain(secret);
        expect(htmlText).not.toContain(secret);
      }

      // Rejects caller leakage fields
      expect(() => buildBlindMotionPacket({
        runDir,
        outDir: join(outDir, 'leak'),
        designDoc: 'Players should notice overdrive',
      })).toThrow(/ISOLATION_LEAKAGE/);
    } finally {
      rmSync(runDir, { recursive: true, force: true });
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('never silently passes missing review and enforces SHA-256, isolation, and perception gates', () => {
    const runDir = createSealedRunDir();
    const outDir = mkdtempSync(join(tmpdir(), 'blind-motion-val-'));
    try {
      const { packet } = buildBlindMotionPacket({ runDir, outDir, frameCount: 6 });

      // Missing review -> uncovered (not ok)
      const missing = validateBlindMotionReview(packet, null);
      expect(missing.status).toBe('uncovered');
      expect(missing.ok).toBe(false);
      expect(missing.blockers).toContain('BLIND_MOTION_REVIEW_MISSING');

      // Tampered SHA -> fail
      const badSha = validateBlindMotionReview(packet, {
        packetSha256: 'deadbeef',
        isolated: true,
        reviewer: 'blind-vlm-1',
        whatHappened: '左侧角色发射光球击中右侧敌人后敌人闪烁后退',
        playerCauseVisible: 'yes',
        mysterySymbols: 'none',
        motionClarity: 'pass',
      });
      expect(badSha.status).toBe('fail');
      expect(badSha.blockers).toContain('PACKET_SHA_MISMATCH');

      // Non-isolated review -> fail
      const nonIsolated = validateBlindMotionReview(packet, {
        packetSha256: packet.packetSha256,
        isolated: false,
        reviewer: 'author-agent',
        whatHappened: '左侧角色发射光球击中右侧敌人后敌人闪烁后退',
        playerCauseVisible: 'yes',
        mysterySymbols: 'none',
        motionClarity: 'pass',
      });
      expect(nonIsolated.status).toBe('fail');
      expect(nonIsolated.blockers).toContain('ISOLATION_NOT_CONFIRMED');

      // Blocking perception failure (invisible cause + mystery symbols + motion fail)
      const blindFail = validateBlindMotionReview(packet, {
        packetSha256: packet.packetSha256,
        isolated: true,
        reviewer: 'blind-vlm-2',
        whatHappened: '画面底部出现几个绿色图标和锁链，看不出刚才点击改变了什么，右侧单位突然消失',
        playerCauseVisible: 'no',
        mysterySymbols: 'blocking',
        motionClarity: 'fail',
      });
      expect(blindFail.status).toBe('fail');
      expect(blindFail.ok).toBe(false);
      expect(blindFail.blockers).toEqual(
        expect.arrayContaining(['PLAYER_CAUSE_INVISIBLE', 'BLOCKING_MYSTERY_SYMBOLS', 'MOTION_CLARITY_FAIL']),
      );

      // Clean perception with audio missing warning -> warn (ok: true)
      const cleanWithAudioWarn = validateBlindMotionReview(packet, {
        packetSha256: packet.packetSha256,
        isolated: true,
        reviewer: 'blind-vlm-3',
        whatHappened: '点击中心后蓝色圆环扩散，右侧两个敌人被震退并变红闪烁',
        playerCauseVisible: 'yes',
        mysterySymbols: 'none',
        motionClarity: 'pass',
      });
      expect(cleanWithAudioWarn.status).toBe('warn');
      expect(cleanWithAudioWarn.ok).toBe(true);
      expect(cleanWithAudioWarn.warnings).toContain('AUDIO_MISSING');

      // Clean perception on packet with verified audio signal -> pass
      const cleanSignalPacket = { ...packet, warnings: [], audio: { ...packet.audio, status: 'signal' } };
      const cleanPass = validateBlindMotionReview(cleanSignalPacket, {
        packetSha256: cleanSignalPacket.packetSha256,
        isolated: true,
        reviewer: 'blind-vlm-4',
        whatHappened: '点击中心后蓝色圆环扩散，右侧两个敌人被震退并变红闪烁',
        playerCauseVisible: 'yes',
        mysterySymbols: 'none',
        motionClarity: 'pass',
        audioAlignment: 'yes',
      });
      expect(cleanPass.status).toBe('pass');
      expect(cleanPass.ok).toBe(true);
      expect(cleanPass.blockers).toEqual([]);
      expect(cleanPass.warnings).toEqual([]);
    } finally {
      rmSync(runDir, { recursive: true, force: true });
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('exposes blind-motion and verify-motion subcommands through play-evidence CLI', () => {
    const runDir = createSealedRunDir();
    const outRoot = mkdtempSync(join(tmpdir(), 'blind-motion-cli-'));
    try {
      const gen = spawnSync(
        process.execPath,
        ['scripts/play-evidence/index.mjs', 'blind-motion', runDir, '--frames', '6', '--out', outRoot],
        { encoding: 'utf8' },
      );
      expect(gen.status).toBe(0);
      const genOut = JSON.parse(gen.stdout);
      expect(genOut.status).toBe('uncovered');
      expect(genOut.packetSha256).toMatch(/^[a-f0-9]{64}$/);

      // Without review file -> exit 1 (uncovered)
      const uncoveredRun = spawnSync(
        process.execPath,
        ['scripts/play-evidence/index.mjs', 'verify-motion', genOut.packetPath],
        { encoding: 'utf8' },
      );
      expect(uncoveredRun.status).toBe(1);
      expect(JSON.parse(uncoveredRun.stdout).status).toBe('uncovered');

      // With valid blind review -> exit 0
      const reviewPath = join(outRoot, 'review.json');
      saveJson(reviewPath, {
        packetSha256: genOut.packetSha256,
        isolated: true,
        reviewer: 'blind-critic-cli',
        whatHappened: '按下后中心扩散冲击波，目标受击并产生明显位移',
        playerCauseVisible: 'yes',
        mysterySymbols: 'none',
        motionClarity: 'pass',
      });
      const verifiedRun = spawnSync(
        process.execPath,
        ['scripts/play-evidence/index.mjs', 'verify-motion', genOut.packetPath, reviewPath],
        { encoding: 'utf8' },
      );
      expect(verifiedRun.status).toBe(0);
      expect(JSON.parse(verifiedRun.stdout).ok).toBe(true);
    } finally {
      rmSync(runDir, { recursive: true, force: true });
      rmSync(outRoot, { recursive: true, force: true });
    }
  });
});
