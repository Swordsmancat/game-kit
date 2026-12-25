/**
 * External multi-project SDK manager for `game-kit`.
 * Enables independent game repositories OUTSIDE `e:\game-kit` to consume versioned `@game-kit/*`
 * packages, run framework CLI/audit/asset pipelines, sync `.agents/skills/`, link local framework
 * packages for feedback iteration, and upgrade cleanly across releases.
 *
 * Usage:
 *   npm run sdk:pack [-- --version 0.2.0]
 *   npm run sdk:init -- <target-dir> [--slug my-game] [--title "My Game"] [--plugins audio,feel] [--install]
 *   npm run sdk:upgrade -- --project <dir> [--version 0.2.0] [--install]
 *   npm run sdk:sync-skills -- --project <dir>
 *   npm run sdk:link -- --project <dir> --pkgs plugin-runtime,plugin-audio
 *   npm run sdk:unlink -- --project <dir>
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packLocalSdk } from './pack-local-sdk.mjs';

const SKILL_NAMES = ['game-design', 'pixel-art', 'pixelfx'];

function toPosix(p) {
  return p.replaceAll('\\', '/');
}

function toSlug(raw) {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'my-game';
}

function toTitleCase(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

function normalizePkgName(token) {
  const clean = token.trim();
  if (!clean) return null;
  if (clean.startsWith('@game-kit/')) return clean;
  if (['core', 'desktop-host', 'sim-tools', 'cli-guards'].includes(clean)) return `@game-kit/${clean}`;
  if (clean.startsWith('plugin-')) return `@game-kit/${clean}`;
  return `@game-kit/plugin-${clean}`;
}

async function loadReleaseManifest(repoRoot, version, releaseRoot) {
  const root = resolve(releaseRoot ?? join(repoRoot, '.local', 'sdk-releases'));
  const manifestPath = version ? join(root, version, 'manifest.json') : join(root, 'latest.json');
  if (!existsSync(manifestPath)) {
    return packLocalSdk({ repoRoot, version, outRoot: root });
  }
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

function resolveTransitiveGameKitPackages(manifest, requestedNames) {
  const resolved = new Set();
  const queue = [...requestedNames];
  while (queue.length > 0) {
    const name = queue.shift();
    if (!name || resolved.has(name)) continue;
    const entry = manifest.packages[name];
    if (!entry) {
      throw new Error(`Unknown @game-kit SDK package "${name}". Available: ${Object.keys(manifest.packages).join(', ')}`);
    }
    resolved.add(name);
    for (const dep of Object.keys(entry.dependencies ?? {})) {
      if (dep.startsWith('@game-kit/')) queue.push(dep);
    }
  }
  return Array.from(resolved).sort();
}

function fileSpecifier(absPath) {
  return `file:${toPosix(resolve(absPath))}`;
}

function cleanNpmEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^npm_config_/i.test(k)) continue;
    if (v !== undefined) env[k] = v;
  }
  return env;
}

export function syncSkillsToProject(repoRoot, projectDir) {
  const targetProject = resolve(projectDir);
  const srcRoot = join(repoRoot, '.agents', 'skills');
  const dstRoot = join(targetProject, '.agents', 'skills');
  mkdirSync(dstRoot, { recursive: true });

  const synced = [];
  for (const name of SKILL_NAMES) {
    const src = join(srcRoot, name);
    if (!existsSync(src)) continue;
    const dst = join(dstRoot, name);
    rmSync(dst, { recursive: true, force: true });
    cpSync(src, dst, {
      recursive: true,
      filter: (item) => {
        const posix = toPosix(item);
        return !posix.includes('/.local') && !posix.includes('/__pycache__') && !posix.endsWith('.pyc');
      },
    });
    synced.push(name);
  }

  let gitCommit = null;
  try {
    gitCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    gitCommit = null;
  }

  const meta = {
    syncedAt: new Date().toISOString(),
    frameworkRoot: toPosix(repoRoot),
    frameworkCommit: gitCommit,
    skills: synced,
  };
  writeFileSync(join(dstRoot, '.game-kit-skills.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  return meta;
}

function visualTools(root) {
  const pipeline = `${toPosix(root)}/tools/asset-pipelines`;
  const python = process.platform === 'win32' ? 'python' : 'python3';
  return {
    'gk:prepare-sprite': `${python} "${pipeline}/unify_2d_assets.py"`,
    'gk:audit-visual': `${python} "${pipeline}/audit_visual_readability.py"`,
  };
}

export async function initExternalGame(options) {
  const repoRoot = resolve(options.repoRoot);
  const targetDir = resolve(options.targetDir);
  if (existsSync(targetDir) && existsSync(join(targetDir, 'package.json'))) {
    throw new Error(`Target project already contains package.json: ${targetDir}`);
  }

  const slug = toSlug(options.slug ?? basename(targetDir));
  const title = options.title?.trim() || toTitleCase(slug);
  const manifest = await loadReleaseManifest(repoRoot, options.version, options.releaseRoot);

  const requestedRuntime = [
    '@game-kit/core',
    '@game-kit/plugin-runtime',
    ...(options.plugins ?? ['audio']).map(normalizePkgName).filter(Boolean),
  ];
  if (
    (requestedRuntime.includes('@game-kit/plugin-pixel-stage') || requestedRuntime.includes('@game-kit/plugin-ui-kit')) &&
    manifest.packages['@game-kit/plugin-ui-core'] &&
    manifest.packages['@game-kit/plugin-ui-kit']
  ) {
    requestedRuntime.push('@game-kit/plugin-ui-core', '@game-kit/plugin-ui-kit');
  }
  const requestedDev = ['@game-kit/plugin-dev-console', '@game-kit/sim-tools'];
  const allPackages = resolveTransitiveGameKitPackages(manifest, [...requestedRuntime, ...requestedDev]);

  const dependencies = {};
  const devDependencies = {
    typescript: '^7.0.2',
    vite: '^8.3.8',
  };
  const overrides = {};

  for (const name of Array.from(new Set(requestedRuntime)).sort()) {
    dependencies[name] = fileSpecifier(manifest.packages[name].tarball);
  }
  for (const name of Array.from(new Set(requestedDev)).sort()) {
    if (!dependencies[name]) devDependencies[name] = fileSpecifier(manifest.packages[name].tarball);
  }
  for (const name of allPackages) {
    overrides[name] = fileSpecifier(manifest.packages[name].tarball);
    const peers = manifest.packages[name].peerDependencies ?? {};
    if (peers['pixi.js']) dependencies['pixi.js'] = '^8.23.0';
  }

  const fwRootPosix = toPosix(repoRoot);
  const pkgJson = {
    name: slug,
    version: '0.1.0',
    private: true,
    type: 'module',
    description: `${title} — standalone game project consuming @game-kit SDK v${manifest.version}`,
    gameKit: {
      id: slug,
      devAdapter: 'src/dev/adapter.ts',
    },
    scripts: {
      dev: 'vite',
      build: 'vite build',
      typecheck: 'tsc --noEmit -p tsconfig.core.json && tsc --noEmit -p tsconfig.json',
      'gk:inspect': `node "${fwRootPosix}/scripts/game-kit.mjs" --project . inspect`,
      'gk:audit': `node "${fwRootPosix}/scripts/game-kit.mjs" --project . audit --game ${slug}`,
      'gk:upgrade': `node "${fwRootPosix}/scripts/game-kit-sdk.mjs" upgrade --project .`,
      'gk:sync-skills': `node "${fwRootPosix}/scripts/game-kit-sdk.mjs" sync-skills --project .`,
      'gk:pxl': `node "${fwRootPosix}/tools/asset-pipelines/pxl_cli.mjs"`,
      'gk:pixelfx': `node "${fwRootPosix}/tools/asset-pipelines/pixelfx_cli.mjs"`,
      'gk:pixel-audit': `node "${fwRootPosix}/tools/asset-pipelines/audit_pixel_craft.mjs"`,
      'gk:forge-pixel': `python "${fwRootPosix}/tools/asset-pipelines/forge_hd_pixel.py"`,
      'gk:compile-bible': `python "${fwRootPosix}/tools/asset-pipelines/compile_visual_bible.py"`,
      ...visualTools(repoRoot),
      'gk:audit-ui': `node --experimental-strip-types "${fwRootPosix}/scripts/audit-ui.mjs"`,
    },
    dependencies,
    devDependencies,
    overrides,
  };

  mkdirSync(join(targetDir, 'src', 'core'), { recursive: true });
  mkdirSync(join(targetDir, 'src', 'dev'), { recursive: true });

  writeFileSync(join(targetDir, 'package.json'), `${JSON.stringify(pkgJson, null, 2)}\n`, 'utf8');
  writeFileSync(
    join(targetDir, 'vite.config.ts'),
    `import { defineConfig } from 'vite';\n\nexport default defineConfig({\n  base: './',\n});\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'tsconfig.core.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2022'],
          strict: true,
          noUncheckedIndexedAccess: true,
          verbatimModuleSyntax: true,
          isolatedModules: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ['src/core/**/*.ts'],
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          types: ['vite/client'],
          strict: true,
          noUncheckedIndexedAccess: true,
          verbatimModuleSyntax: true,
          isolatedModules: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ['src/**/*.ts'],
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, '.gitignore'),
    `node_modules/\ndist/\n.local/\ntest-results/\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'index.html'),
    `<!doctype html>\n<html lang="zh-CN">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <link rel="icon" href="data:," />\n    <title>${title}</title>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/src/main.ts"></script>\n  </body>\n</html>\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'src', 'style.css'),
    `* { box-sizing: border-box; user-select: none; }\nhtml, body, #app {\n  margin: 0;\n  padding: 0;\n  width: 100vw;\n  height: 100vh;\n  overflow: hidden;\n  background: #090d16;\n}\n#stage-canvas {\n  display: block;\n  width: 100%;\n  height: 100%;\n}\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'src', 'core', 'state.ts'),
    `import { Rng, mixSeed } from '@game-kit/core';\n\nexport interface GameState {\n  readonly seed: number;\n  readonly tick: number;\n  readonly actionCount: number;\n  readonly score: number;\n}\n\nexport type GameAction =\n  | { readonly kind: 'step'; readonly dtSec: number }\n  | { readonly kind: 'act' };\n\nexport function createInitialState(seed = 101): GameState {\n  return { seed, tick: 0, actionCount: 0, score: 0 };\n}\n\nexport function applyAction(state: GameState, action: GameAction): GameState {\n  if (action.kind === 'step') {\n    return { ...state, tick: state.tick + 1 };\n  }\n  const nextActionCount = state.actionCount + 1;\n  const rng = new Rng(mixSeed(state.seed, nextActionCount));\n  const gain = rng.range(10, 25);\n  return { ...state, actionCount: nextActionCount, score: state.score + gain };\n}\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'src', 'main.ts'),
    `import './style.css';\nimport { createFixedStepClock } from '@game-kit/plugin-runtime/pure';\nimport { applyAction, createInitialState, type GameState } from './core/state';\n\nconst app = document.querySelector<HTMLDivElement>('#app')!;\nconst canvas = document.createElement('canvas');\ncanvas.id = 'stage-canvas';\napp.appendChild(canvas);\nconst ctx = canvas.getContext('2d')!;\n\nlet state: GameState = createInitialState(101);\nconst clock = createFixedStepClock({ stepMs: 1000 / 60 });\n\nfunction resize(): void {\n  canvas.width = window.innerWidth;\n  canvas.height = window.innerHeight;\n}\nresize();\nwindow.addEventListener('resize', resize);\nwindow.addEventListener('blur', () => clock.onBlur());\ncanvas.addEventListener('pointerdown', () => {\n  state = applyAction(state, { kind: 'act' });\n});\n\nlet lastTs = performance.now();\nfunction frame(now: number): void {\n  const dtMs = Math.min(50, Math.max(0, now - lastTs));\n  lastTs = now;\n  clock.advance(dtMs, (_step, dtSec) => {\n    state = applyAction(state, { kind: 'step', dtSec });\n  });\n  ctx.fillStyle = '#090d16';\n  ctx.fillRect(0, 0, canvas.width, canvas.height);\n  requestAnimationFrame(frame);\n}\nrequestAnimationFrame(frame);\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'src', 'dev', 'adapter.ts'),
    `import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';\nimport { applyAction, createInitialState, type GameAction, type GameState } from '../core/state';\n\nexport function createGameDevAdapter(): GameAdapter<GameState, GameAction> {\n  return {\n    id: ${JSON.stringify(slug)},\n    title: ${JSON.stringify(title)},\n    gameVersion: '0.1.0',\n    contentVersion: 'c1',\n    modes: ['headless', 'replay'],\n    defaultScenario: 'opening',\n    scenarios: [\n      {\n        id: 'opening',\n        description: 'Default deterministic start',\n        origin: 'gameplay',\n        defaultSeed: 101,\n        createInitialState: (seed) => createInitialState(seed),\n      },\n    ],\n    actions: [\n      { kind: 'step', description: 'Advance one fixed tick', example: { kind: 'step', dtSec: 1 / 60 } },\n      { kind: 'act', description: 'Execute primary player action', example: { kind: 'act' } },\n    ],\n    parameters: { version: '1', parameters: [] },\n    policies: [],\n    metrics: [],\n    applyAction: (state, action) => ({ state: applyAction(state, action), events: [] }),\n    summarizeState: (state) => ({ tick: state.tick, score: state.score }),\n    extractCheckpoint: (state) => ({ tick: state.tick, score: state.score }),\n  };\n}\n`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'AGENTS.md'),
    `# ${title} — Project Rules

- Keep deterministic gameplay in \`src/core/\` (no DOM or renderer imports; verify via \`tsconfig.core.json\`).
- Start with \`.agents/skills/game-design/SKILL.md\`. Choose gameplay space, camera, art medium and UI treatment independently. Installed plugins are capabilities, not style decisions.
- Before playable UI, read \`references/art-direction.md\` and \`references/art-ui.md\` in that skill. Test the same action and a contrasting outcome in the actual scene, including the busiest moment. Avoid dashboard layouts.
- Compile the project Visual Bible with \`npm run gk:compile-bible\`. For PNGs use \`gk:prepare-sprite\` and \`gk:audit-visual\`; set \`style_anchor.sprite_mode\` to \`smooth\` for painted or vector exports, \`pixel\` for palette-locked sprites. Only use \`pixel-art\` and \`pixelfx\` for the pixel layers of a confirmed pixel/HD-Pixel direction.
- Check normal gameplay and each open DOM panel with \`npm run gk:audit-ui -- --url <URL> --require-theme --click <trigger> --expect-visible <panel>\`. Use \`--forbid-system-fonts\` for required custom fonts. Only pixel UI requires \`--pixel\`, a matching font grid and pixel 9-slice. Inspect canvas content in motion separately.
- Refresh framework skills with \`npm run gk:sync-skills\`; upgrade SDK packages explicitly with \`npm run gk:upgrade\`.
`,
    'utf8',
  );

  const skillsMeta = syncSkillsToProject(repoRoot, targetDir);
  const projectMeta = {
    schemaVersion: 1,
    slug,
    title,
    frameworkRoot: fwRootPosix,
    sdkVersion: manifest.version,
    releaseDir: manifest.releaseDir,
    frameworkCommit: manifest.gitCommit,
    linkedPackages: [],
    skillsSyncedAt: skillsMeta.syncedAt,
  };
  writeFileSync(join(targetDir, '.game-kit.json'), `${JSON.stringify(projectMeta, null, 2)}\n`, 'utf8');

  if (options.install) {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npmBin, ['install', '--prefer-offline', '--no-audit', '--no-fund'], {
      cwd: targetDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: cleanNpmEnv(),
    });
  }

  return { targetDir, slug, sdkVersion: manifest.version, packages: allPackages, skills: skillsMeta.skills };
}

export async function upgradeExternalGame(options) {
  const repoRoot = resolve(options.repoRoot);
  const projectDir = resolve(options.projectDir);
  const pkgPath = join(projectDir, 'package.json');
  if (!existsSync(pkgPath)) throw new Error(`Missing package.json in ${projectDir}`);

  const manifest = await loadReleaseManifest(repoRoot, options.version, options.releaseRoot);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const directGameKit = [
    ...Object.keys(pkg.dependencies ?? {}).filter((k) => k.startsWith('@game-kit/')),
    ...Object.keys(pkg.devDependencies ?? {}).filter((k) => k.startsWith('@game-kit/')),
  ];
  const allPackages = resolveTransitiveGameKitPackages(manifest, directGameKit);

  const overrides = { ...(pkg.overrides ?? {}) };
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    if (name.startsWith('@game-kit/') && manifest.packages[name]) {
      pkg.dependencies[name] = fileSpecifier(manifest.packages[name].tarball);
    }
  }
  for (const name of Object.keys(pkg.devDependencies ?? {})) {
    if (name.startsWith('@game-kit/') && manifest.packages[name]) {
      pkg.devDependencies[name] = fileSpecifier(manifest.packages[name].tarball);
    }
  }
  for (const name of allPackages) {
    overrides[name] = fileSpecifier(manifest.packages[name].tarball);
  }
  pkg.overrides = overrides;
  pkg.scripts = { ...visualTools(repoRoot), ...pkg.scripts };
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  const skillsMeta = syncSkillsToProject(repoRoot, projectDir);
  const metaPath = join(projectDir, '.game-kit.json');
  const prevMeta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {};
  const nextMeta = {
    ...prevMeta,
    frameworkRoot: toPosix(repoRoot),
    sdkVersion: manifest.version,
    releaseDir: manifest.releaseDir,
    frameworkCommit: manifest.gitCommit,
    linkedPackages: [],
    skillsSyncedAt: skillsMeta.syncedAt,
  };
  writeFileSync(metaPath, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8');

  if (options.install) {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npmBin, ['install', '--prefer-offline', '--no-audit', '--no-fund'], {
      cwd: projectDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: cleanNpmEnv(),
    });
  }
  return {
    projectDir,
    fromVersion: prevMeta.sdkVersion ?? 'unknown',
    toVersion: manifest.version,
    updatedPackages: allPackages,
    skills: skillsMeta.skills,
  };
}

export async function linkExternalGamePackages(options) {
  const repoRoot = resolve(options.repoRoot);
  const projectDir = resolve(options.projectDir);
  const pkgPath = join(projectDir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const normalized = options.pkgs.map(normalizePkgName).filter(Boolean);
  if (normalized.length === 0) throw new Error('Specify --pkgs core,plugin-runtime,... to link');

  // Rebuild staged dist/ for only the requested packages so local edits are immediately consumable
  const manifest = await packLocalSdk({
    repoRoot,
    only: normalized.map((n) => n.replace(/^@game-kit\//, '')),
    version: '0.0.0-dev',
    outRoot: join(repoRoot, '.local', 'sdk-dev-links'),
  });

  const overrides = { ...(pkg.overrides ?? {}) };
  for (const name of normalized) {
    const entry = manifest.packages[name];
    if (!entry) throw new Error(`Package "${name}" was not built`);
    const spec = fileSpecifier(entry.tarball);
    overrides[name] = spec;
    if (pkg.dependencies?.[name]) pkg.dependencies[name] = spec;
    if (pkg.devDependencies?.[name]) pkg.devDependencies[name] = spec;
  }
  pkg.overrides = overrides;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  const metaPath = join(projectDir, '.game-kit.json');
  const prevMeta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {};
  writeFileSync(
    metaPath,
    `${JSON.stringify({ ...prevMeta, linkedPackages: normalized }, null, 2)}\n`,
    'utf8',
  );
  if (options.install) {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npmBin, ['install', '--prefer-offline', '--no-audit', '--no-fund'], {
      cwd: projectDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: cleanNpmEnv(),
    });
  }
  return { projectDir, linked: normalized };
}

function parseCli(argv) {
  const [command, ...rest] = argv;
  const opts = { positionals: [] };
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (a === '--project') opts.projectDir = rest[++i];
    else if (a === '--slug') opts.slug = rest[++i];
    else if (a === '--title') opts.title = rest[++i];
    else if (a === '--version') opts.version = rest[++i];
    else if (a === '--plugins') opts.plugins = (rest[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--pkgs') opts.pkgs = (rest[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--install') opts.install = true;
    else opts.positionals.push(a);
  }
  return { command, opts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { command, opts } = parseCli(process.argv.slice(2));

  if (command === 'init') {
    const targetDir = opts.positionals[0] ?? opts.projectDir;
    if (!targetDir) {
      console.error('Usage: npm run sdk:init -- <target-dir> [--slug my-game] [--title "My Game"] [--plugins audio,feel] [--install]');
      process.exit(1);
    }
    const res = await initExternalGame({ repoRoot, targetDir, ...opts });
    console.log('[sdk:init]', JSON.stringify(res, null, 2));
  } else if (command === 'upgrade' || command === 'unlink') {
    const projectDir = opts.projectDir ?? opts.positionals[0] ?? process.cwd();
    const res = await upgradeExternalGame({ repoRoot, projectDir, ...opts });
    console.log(`[sdk:${command}]`, JSON.stringify(res, null, 2));
  } else if (command === 'sync-skills') {
    const projectDir = opts.projectDir ?? opts.positionals[0] ?? process.cwd();
    const res = syncSkillsToProject(repoRoot, projectDir);
    console.log('[sdk:sync-skills]', JSON.stringify(res, null, 2));
  } else if (command === 'link') {
    const projectDir = opts.projectDir ?? opts.positionals[0] ?? process.cwd();
    const res = await linkExternalGamePackages({ repoRoot, projectDir, pkgs: opts.pkgs ?? [], install: opts.install });
    console.log('[sdk:link]', JSON.stringify(res, null, 2));
  } else {
    console.error('Usage: node scripts/game-kit-sdk.mjs <init|upgrade|sync-skills|link|unlink> [options]');
    process.exit(1);
  }
}
