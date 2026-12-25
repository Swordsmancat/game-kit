import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished } from 'vitest';
import { packLocalSdk } from '../scripts/pack-local-sdk.mjs';
import {
  initExternalGame,
  syncSkillsToProject,
  upgradeExternalGame,
} from '../scripts/game-kit-sdk.mjs';
import { discoverExternalAdapterManifest } from '../scripts/workspaceAdapters.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('external game SDK decoupling & multi-project sync', () => {
  it('packs local tarballs, scaffolds an external game, runs --project inspect/audit, and upgrades versions', async () => {
    const tmpRoot = mkdtempSync(join(tmpdir(), 'gk-sdk-test-'));
    onTestFinished(() => rmSync(tmpRoot, { recursive: true, force: true }));

    const releaseRoot = join(tmpRoot, 'releases');
    const extGameDir = join(tmpRoot, 'balatro-like');
    const subset = ['core', 'plugin-runtime', 'plugin-tuning', 'plugin-dev-console', 'sim-tools'];

    // 1. Pack v0.9.0-test local SDK subset
    const v1 = await packLocalSdk({
      repoRoot,
      version: '0.9.0-test',
      outRoot: releaseRoot,
      only: subset,
    });
    expect(v1.version).toBe('0.9.0-test');
    expect(Object.keys(v1.packages)).toHaveLength(subset.length);
    for (const info of Object.values(v1.packages)) {
      expect(existsSync(info.tarball)).toBe(true);
      expect(info.size).toBeGreaterThan(200);
    }

    // 2. Scaffold an external standalone game outside E:\game-kit
    const initResult = await initExternalGame({
      repoRoot,
      targetDir: extGameDir,
      title: 'Balatro Like',
      plugins: [],
      version: '0.9.0-test',
      releaseRoot,
      install: false,
    });
    expect(initResult.slug).toBe('balatro-like');
    expect(initResult.sdkVersion).toBe('0.9.0-test');

    const pkg = JSON.parse(readFileSync(join(extGameDir, 'package.json'), 'utf8'));
    expect(pkg.gameKit).toEqual({ id: 'balatro-like', devAdapter: 'src/dev/adapter.ts' });
    expect(pkg.dependencies['@game-kit/core']).toContain('0.9.0-test');
    expect(pkg.overrides['@game-kit/plugin-tuning']).toContain('0.9.0-test');
    expect(pkg.scripts['gk:forge-pixel']).toContain('forge_hd_pixel.py');
    expect(pkg.scripts['gk:compile-bible']).toContain('compile_visual_bible.py');
    expect(pkg.scripts['gk:audit-ui']).toContain('audit-ui.mjs');
    expect(readFileSync(join(extGameDir, 'AGENTS.md'), 'utf8')).toContain('art-ui.md');
    expect(readFileSync(join(extGameDir, 'vite.config.ts'), 'utf8')).not.toContain('workspaceAliases');

    // Synced skills present
    for (const skill of ['game-design', 'pixel-art', 'pixelfx']) {
      expect(existsSync(join(extGameDir, '.agents', 'skills', skill, 'SKILL.md'))).toBe(true);
    }

    // 3. External adapter discovery + CLI --project inspect & audit
    const discovered = discoverExternalAdapterManifest(extGameDir);
    expect(discovered).toHaveLength(1);
    expect(discovered[0]?.id).toBe('balatro-like');

    const inspectOut = execFileSync(
      process.execPath,
      ['scripts/game-kit.mjs', '--project', extGameDir, 'inspect'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    const inspectJson = JSON.parse(inspectOut);
    expect(inspectJson.ok).toBe(true);
    expect(inspectJson.data.games.map((g) => g.id)).toEqual(['balatro-like']);

    const auditOut = execFileSync(
      process.execPath,
      ['scripts/game-kit.mjs', '--project', extGameDir, 'audit', '--game', 'balatro-like'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    const auditJson = JSON.parse(auditOut);
    expect(auditJson.ok).toBe(true);

    const image = join(extGameDir, 'transparent.png');
    const python = process.platform === 'win32' ? 'python' : 'python3';
    execFileSync(python, ['-c', 'from PIL import Image; import sys; Image.new("RGBA",(4,4),(80,12,44,90)).save(sys.argv[1])', image]);
    writeFileSync(join(extGameDir, 'paint.json'), JSON.stringify({ formatVersion: 2,
      style_anchor: { sprite_mode: 'smooth' }, palette_tokens: { sky: { hex: ['#e2e3e2'] } } }));
    execSync('npm run --silent gk:prepare-sprite -- --bible paint.json --input transparent.png --out finished.png', { cwd: extGameDir });

    // 4. Pack v0.9.1-test and upgrade external project cleanly
    // Older projects may already use one command for their own asset processing.
    const projectRules = join(extGameDir, 'AGENTS.md');
    writeFileSync(projectRules, 'Project-specific paper cutouts.');
    pkg.scripts['gk:prepare-sprite'] = 'node prepare-cutouts.mjs';
    delete pkg.scripts['gk:audit-visual'];
    writeFileSync(join(extGameDir, 'package.json'), JSON.stringify(pkg));
    await packLocalSdk({
      repoRoot,
      version: '0.9.1-test',
      outRoot: releaseRoot,
      only: subset,
    });
    const up = await upgradeExternalGame({
      repoRoot,
      projectDir: extGameDir,
      version: '0.9.1-test',
      releaseRoot,
      install: false,
    });
    expect(up.fromVersion).toBe('0.9.0-test');
    expect(up.toVersion).toBe('0.9.1-test');

    const upgradedPkg = JSON.parse(readFileSync(join(extGameDir, 'package.json'), 'utf8'));
    expect(upgradedPkg.dependencies['@game-kit/core']).toContain('0.9.1-test');
    expect(upgradedPkg.overrides['@game-kit/sim-tools']).toContain('0.9.1-test');
    expect(upgradedPkg.scripts['gk:prepare-sprite']).toBe('node prepare-cutouts.mjs');
    expect(readFileSync(projectRules, 'utf8')).toBe('Project-specific paper cutouts.');
    const report = execSync('npm run --silent gk:audit-visual -- --mode sprite --bible paint.json --image finished.png',
      { cwd: extGameDir, encoding: 'utf8' });
    expect(JSON.parse(report)).toMatchObject({ ok: true, visiblePixels: 16 });

    const meta = JSON.parse(readFileSync(join(extGameDir, '.game-kit.json'), 'utf8'));
    expect(meta.sdkVersion).toBe('0.9.1-test');

    // 5. Explicit skill sync refreshes metadata
    const synced = syncSkillsToProject(repoRoot, extGameDir);
    expect(synced.skills).toEqual(['game-design', 'pixel-art', 'pixelfx']);
  }, 60_000);
});
