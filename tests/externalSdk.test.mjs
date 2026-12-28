import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { packLocalSdk } from '../scripts/pack-local-sdk.mjs';
import {
  initExternalGame,
  syncSkillsToProject,
  upgradeExternalGame,
} from '../scripts/game-kit-sdk.mjs';
import { discoverExternalAdapterManifest } from '../scripts/workspaceAdapters.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artCommand = `python "${repoRoot.replaceAll('\\', '/')}/tools/asset-pipelines/local_art.py"`;
const skills = ['game-design', 'pixel-art', 'pixelfx', 'local-art'];

describe('external game SDK decoupling & multi-project sync', () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'gk-sdk-test-'));
  const releaseRoot = join(tmpRoot, 'releases');
  const subset = ['core', 'plugin-runtime', 'plugin-tuning', 'plugin-dev-console', 'sim-tools', 'plugin-pixel-world'];
  let v1;
  beforeAll(async () => {
    const pack = version => packLocalSdk({ repoRoot, version, outRoot: releaseRoot, only: subset });
    v1 = await pack('0.9.0-test');
    await pack('0.9.1-test');
  }, 60_000);
  afterAll(() => rmSync(tmpRoot, { recursive: true, force: true }));

  it('makes the Three.js peer and its types available when a new game selects the pixel world', async () => {
    const targetDir = join(tmpRoot, 'forest');
    await initExternalGame({ repoRoot, targetDir, version: v1.version, releaseRoot, plugins: ['pixel-world'], install: false });
    const game = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf8'));
    const peer = v1.packages['@game-kit/plugin-pixel-world'].peerDependencies.three;
    expect(peer).toBeTruthy();
    expect(game.dependencies.three).toBe(peer);
    expect(game.devDependencies['@types/three']).toBe(peer);
    expect(game.dependencies['pixi.js']).toBeUndefined();
  });
  it('packs local tarballs, scaffolds an external game, runs --project inspect/audit, and upgrades versions', async () => {
    const extGameDir = join(tmpRoot, 'balatro-like');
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
    expect(pkg.dependencies.three).toBeUndefined();
    expect(pkg.devDependencies['@types/three']).toBeUndefined();
    expect(pkg.dependencies['@game-kit/core']).toContain('0.9.0-test');
    expect(pkg.overrides['@game-kit/plugin-tuning']).toContain('0.9.0-test');
    expect(pkg.scripts['gk:forge-pixel']).toContain('forge_hd_pixel.py');
    expect(pkg.scripts['gk:compile-bible']).toContain('compile_visual_bible.py');
    expect(pkg.scripts['gk:art']).toBe(artCommand);
    expect(pkg.scripts['gk:audit-ui']).toContain('audit-ui.mjs');
    expect(readFileSync(join(extGameDir, 'AGENTS.md'), 'utf8')).toContain('art-ui.md');
    expect(readFileSync(join(extGameDir, 'vite.config.ts'), 'utf8')).not.toContain('workspaceAliases');

    // Synced skills present
    for (const skill of skills) {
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
    delete pkg.scripts['gk:art'];
    writeFileSync(join(extGameDir, 'package.json'), JSON.stringify(pkg));
    const localSkill = join(extGameDir, '.agents/skills/game-design/SKILL.md');
    const originalSkill = readFileSync(localSkill, 'utf8');
    writeFileSync(localSkill, 'Local project rules');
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
    expect(upgradedPkg.scripts['gk:art']).toBe(artCommand);
    expect(execSync('npm run --silent gk:art -- --help', { cwd: extGameDir, encoding: 'utf8' })).toContain('--help');
    upgradedPkg.scripts['gk:art'] = 'node studio-art.mjs';
    writeFileSync(join(extGameDir, 'package.json'), JSON.stringify(upgradedPkg));
    await upgradeExternalGame({ repoRoot, projectDir: extGameDir, version: up.toVersion, releaseRoot });
    expect(json(join(extGameDir, 'package.json')).scripts['gk:art']).toBe('node studio-art.mjs');
    expect(readFileSync(projectRules, 'utf8')).toBe('Project-specific paper cutouts.');
    const report = execSync('npm run --silent gk:audit-visual -- --mode sprite --bible paint.json --image finished.png',
      { cwd: extGameDir, encoding: 'utf8' });
    expect(JSON.parse(report)).toMatchObject({ ok: true, visiblePixels: 16 });

    const meta = JSON.parse(readFileSync(join(extGameDir, '.game-kit.json'), 'utf8'));
    expect(meta.sdkVersion).toBe('0.9.1-test');

    expect(readFileSync(localSkill, 'utf8')).toBe('Local project rules');
    expect(syncSkillsToProject(repoRoot, extGameDir, { dryRun: true }).conflicts).toContain('game-design/SKILL.md');
    expect(() => syncSkillsToProject(repoRoot, extGameDir)).toThrow(/Local skill edits/);
    expect(readFileSync(localSkill, 'utf8')).toBe('Local project rules');
    writeFileSync(localSkill, originalSkill);
    const synced = syncSkillsToProject(repoRoot, extGameDir);
    expect(synced.skills).toEqual(skills);
  }, 60_000);

  const sdk = (project, command, args, code = 0) => {
    const release = ['adopt', 'upgrade', 'unlink'].includes(command) ? ['--release-root', releaseRoot] : [];
    const result = spawnSync(process.execPath, ['scripts/game-kit-sdk.mjs', command, '--project', project, ...release, ...args],
      { encoding: 'utf8', cwd: repoRoot });
    expect(result.status, result.stderr || result.stdout).toBe(code);
    return code === 2 ? result.stderr : JSON.parse(result.stdout);
  };
  const adoption = ['--version', '0.9.0-test', '--pkgs', 'dev-console', '--slug', 'harbor',
    '--adapter', 'my-rules.mjs', '--scripts', 'inspect,audit,execute,replay'];
  const json = file => JSON.parse(readFileSync(file, 'utf8'));
  function existing(overrides = {}) {
    const dir = mkdtempSync(join(tmpRoot, 'existing-'));
    const pkg = { name: 'studio-game', version: '4.2.0', private: true, type: 'module',
      scripts: { build: 'node custom-build.js', postinstall: 'node should-not-execute.js' },
      gameKit: { studio: 'independent' }, overrides: { other: '3.0.0' }, ...overrides };
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ name: pkg.name, version: pkg.version, lockfileVersion: 3,
      packages: { '': { name: pkg.name, version: pkg.version } } }));
    copyFileSync(join(repoRoot, 'tests/playEvidenceFixture/harbor/adapter.mjs'), join(dir, 'my-rules.mjs'));
    mkdirSync(join(dir, '.agents/skills/game-design'), { recursive: true });
    writeFileSync(join(dir, '.agents/skills/game-design/SKILL.md'), 'Mine');
    return dir;
  }

  it('previews without writing, pins an existing game and its lock, then upgrades and unlinks without touching skills', () => {
    const dir = existing();
    const pkg = join(dir, 'package.json'), lock = join(dir, 'package-lock.json');
    const original = readFileSync(pkg), originalLock = readFileSync(lock);
    const preview = sdk(dir, 'adopt', [...adoption, '--install']);
    expect(preview.dryRun).toBe(true);
    expect(preview.updatedPackages).toEqual(['@game-kit/core', '@game-kit/plugin-dev-console', '@game-kit/plugin-tuning', '@game-kit/sim-tools']);
    expect(readFileSync(pkg)).toEqual(original);
    expect(existsSync(join(dir, '.game-kit.json'))).toBe(false);
    expect(existsSync(join(dir, 'node_modules'))).toBe(false);
    const apply = [...adoption, '--apply', '--install'];
    const first = sdk(dir, 'adopt', apply);
    expect(first.changes).toEqual(preview.changes);
    expect(readFileSync(join(first.backup, 'package.json'))).toEqual(original);
    expect(readFileSync(join(first.backup, 'package-lock.json'))).toEqual(originalLock);
    expect(json(pkg)).toMatchObject({ version: '4.2.0', gameKit: { id: 'harbor', devAdapter: 'my-rules.mjs', studio: 'independent' },
      scripts: { build: 'node custom-build.js', postinstall: 'node should-not-execute.js' }, overrides: { other: '3.0.0' } });
    expect(json(pkg).dependencies).toBeUndefined();
    expect(Object.keys(json(pkg).devDependencies)).toEqual(['@game-kit/plugin-dev-console']);
    for (const name of preview.updatedPackages) {
      expect(json(lock).packages[`node_modules/${name}`]).toMatchObject({ version: '0.9.0-test', integrity: expect.stringMatching(/^sha512-/) });
    }
    expect(JSON.parse(execSync('npm run --silent gk:inspect', { cwd: dir, encoding: 'utf8' })).data.games.map(g => g.id)).toEqual(['harbor']);
    const locked = readFileSync(lock);
    expect(sdk(dir, 'adopt', apply)).toMatchObject({ changes: [], installed: false });
    expect(readFileSync(lock)).toEqual(locked);
    expect(readdirSync(join(dir, '.local/sdk-backups'))).toHaveLength(1);
    const upgrade = ['--version', '0.9.1-test'];
    expect(sdk(dir, 'upgrade', [...upgrade, '--dry-run']).toVersion).toBe('0.9.1-test');
    expect(json(pkg).devDependencies['@game-kit/plugin-dev-console']).toContain('0.9.0-test');
    sdk(dir, 'upgrade', [...upgrade, '--install']);
    expect(json(lock).packages['node_modules/@game-kit/core'].version).toBe('0.9.1-test');
    expect(json(pkg).scripts['gk:prepare-sprite']).toBeUndefined();
    expect(json(pkg).scripts['gk:art']).toBeUndefined();
    const linked = sdk(dir, 'link', ['--pkgs', 'core']);
    const link = json(pkg).overrides['@game-kit/core'];
    const build = dirname(dirname(link.slice(5)));
    if (dirname(build) === join(repoRoot, '.local/sdk-dev-links')) onTestFinished(() => rmSync(build, { recursive: true, force: true }));
    expect(linked.linked).toEqual(['@game-kit/core']);
    expect(link).toContain('0.0.0-dev');
    expect(sdk(dir, 'unlink', [], 2)).toMatch(/--version/);
    expect(json(pkg).overrides['@game-kit/core']).toBe(link);
    sdk(dir, 'unlink', ['--version', '0.9.0-test', '--install']);
    expect(json(lock).packages['node_modules/@game-kit/core'].version).toBe('0.9.0-test');
    expect(json(join(dir, '.game-kit.json')).linkedPackages).toEqual([]);
    expect(readFileSync(join(dir, '.agents/skills/game-design/SKILL.md'), 'utf8')).toBe('Mine');
    expect(readdirSync(join(dir, '.agents/skills'))).toEqual(['game-design']);
  }, 45_000);

  it('refuses script, dependency, adapter and release conflicts before touching either repository', () => {
    const dir = existing({ scripts: { 'gk:audit': 'local-audit' }, overrides: { '@game-kit/core': 'local-dev' } });
    const before = readFileSync(join(dir, 'package.json'));
    const result = sdk(dir, 'adopt', adoption, 1);
    expect(result.conflicts).toEqual(expect.arrayContaining(['package.json#scripts.gk:audit', 'package.json#overrides.@game-kit/core']));
    expect(sdk(dir, 'adopt', [...adoption, '--apply'], 2)).toMatch(/no changes written/);
    expect(sdk(dir, 'adopt', ['--pkgs', 'core'], 2)).toMatch(/--version/);
    expect(sdk(dir, 'adopt', ['--version', '9.8.7', '--pkgs', 'core', '--apply'], 2)).toMatch(/Missing SDK release/);
    expect(existsSync(join(releaseRoot, '9.8.7'))).toBe(false);
    symlinkSync(join(repoRoot, 'tests/playEvidenceFixture/harbor'), join(dir, 'outside'), 'junction');
    expect(sdk(dir, 'adopt', ['--pkgs', 'core', '--version', v1.version, '--adapter', 'outside/adapter.mjs', '--apply'], 2)).toMatch(/inside its package/);
    expect(readFileSync(join(dir, 'package.json'))).toEqual(before);
    for (const file of ['.local', '.game-kit.json', 'node_modules']) expect(existsSync(join(dir, file))).toBe(false);
    expect(sdk(dir, 'sync-skills', ['--dry-run'], 1).conflicts).toContain('game-design/SKILL.md');
    expect(sdk(dir, 'sync-skills', [], 2)).toMatch(/Local skill edits/);
    expect(readdirSync(join(dir, '.agents/skills'))).toEqual(['game-design']);
  }, 15_000);

  it('adopts local art without a game adapter and preserves a conflicting studio command', () => {
    const args = ['--version', v1.version, '--pkgs', 'core', '--scripts', 'art'];
    const dir = existing();
    sdk(dir, 'adopt', [...args, '--apply']);
    const pkg = json(join(dir, 'package.json'));
    expect(pkg.scripts['gk:art']).toBe(artCommand);
    expect(pkg.gameKit.devAdapter).toBeUndefined();
    const custom = existing({ scripts: { 'gk:art': 'node studio-art.mjs' } });
    expect(sdk(custom, 'adopt', args, 1).conflicts).toEqual(['package.json#scripts.gk:art']);
    expect(sdk(custom, 'adopt', [...args, '--apply'], 2)).toMatch(/no changes written/);
    expect(json(join(custom, 'package.json')).scripts['gk:art']).toBe('node studio-art.mjs');
  });

  it('keeps runtime choices explicit and refuses a broken transitive pin before apply', () => {
    const dir = existing();
    const args = ['--plugins', 'runtime', '--version', v1.version, '--apply'];
    const release = join(releaseRoot, '0.9.0-malformed');
    mkdirSync(release);
    const manifest = structuredClone(v1);
    manifest.version = '0.9.0-malformed';
    for (const entry of Object.values(manifest.packages)) entry.version = manifest.version;
    manifest.packages['@game-kit/core'].sha256 = '0'.repeat(64);
    writeFileSync(join(release, 'manifest.json'), JSON.stringify(manifest));
    expect(sdk(dir, 'adopt', ['--version', manifest.version, '--plugins', 'runtime', '--apply'], 2)).toMatch(/invalid SDK tarball: @game-kit\/core/);
    expect(existsSync(join(dir, '.game-kit.json'))).toBe(false);
    const original = readFileSync(join(dir, 'package-lock.json'));
    sdk(dir, 'adopt', args);
    const pkg = json(join(dir, 'package.json'));
    expect(Object.keys(pkg.dependencies)).toEqual(['@game-kit/plugin-runtime']);
    expect(pkg.overrides['@game-kit/core']).toContain(v1.version);
    expect(pkg.scripts['gk:inspect']).toBeUndefined();
    expect(readFileSync(join(dir, 'package-lock.json'))).toEqual(original);
    expect(sdk(dir, 'adopt', [...adoption, '--plugins', 'dev-console'], 1).conflicts.join(' ')).toContain('Conflicting dependency groups');
  });

  it('syncs only unmodified managed files and leaves project-only material in place', () => {
    const source = mkdtempSync(join(tmpRoot, 'skills-'));
    const target = mkdtempSync(join(tmpRoot, 'target-'));
    for (const skill of skills) {
      const dir = join(source, '.agents/skills', skill);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'SKILL.md'), 'Initial');
    }
    const from = join(source, '.agents/skills/game-design'), to = join(target, '.agents/skills/game-design');
    writeFileSync(join(from, 'old.md'), 'Managed old file');
    syncSkillsToProject(source, target);
    writeFileSync(join(to, 'local.md'), 'Keep');
    writeFileSync(join(from, 'SKILL.md'), 'New');
    rmSync(join(from, 'old.md'));
    const localArt = join(target, '.agents/skills/local-art/SKILL.md');
    writeFileSync(localArt, 'Studio workflow');
    expect(syncSkillsToProject(source, target, { dryRun: true }).conflicts).toEqual(['local-art/SKILL.md']);
    expect(() => syncSkillsToProject(source, target)).toThrow(/Local skill edits/);
    expect(readFileSync(localArt, 'utf8')).toBe('Studio workflow');
    writeFileSync(localArt, 'Initial');
    const preview = syncSkillsToProject(source, target, { dryRun: true });
    expect(preview.changes).toEqual(expect.arrayContaining([{ action: 'update', path: 'game-design/SKILL.md' },
      { action: 'remove', path: 'game-design/old.md' }]));
    expect(readFileSync(join(to, 'SKILL.md'), 'utf8')).toBe('Initial');
    syncSkillsToProject(source, target);
    expect(readFileSync(join(to, 'SKILL.md'), 'utf8')).toBe('New');
    expect(existsSync(join(to, 'old.md'))).toBe(false);
    expect(readFileSync(join(to, 'local.md'), 'utf8')).toBe('Keep');
    expect(syncSkillsToProject(source, target).changes).toEqual([]);
  });

  it('restores package and lock byte-for-byte when npm rejects an invalid local package', () => {
    const dir = existing({ dependencies: { broken: 'file:missing-package.tgz' } });
    const original = readFileSync(join(dir, 'package.json'));
    const lock = readFileSync(join(dir, 'package-lock.json'));
    expect(sdk(dir, 'adopt', [...adoption, '--apply', '--install'], 2)).toMatch(/Manifests restored/);
    expect(readFileSync(join(dir, 'package.json'))).toEqual(original);
    expect(readFileSync(join(dir, 'package-lock.json'))).toEqual(lock);
    expect(existsSync(join(dir, '.game-kit.json'))).toBe(false);
  }, 15_000);
});
