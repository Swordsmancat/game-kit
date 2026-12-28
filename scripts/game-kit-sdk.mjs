/**
 * External multi-project SDK manager for `game-kit`.
 * Enables independent game repositories OUTSIDE `e:\game-kit` to consume versioned `@game-kit/*`
 * packages, run framework CLI/audit/asset pipelines, sync `.agents/skills/`, link local framework
 * packages for feedback iteration, and upgrade cleanly across releases.
 *
 * Usage:
 *   npm run sdk:pack [-- --version 0.2.0]
 *   npm run sdk:init -- <target-dir> [--slug my-game] [--title "My Game"] [--plugins audio,feel] [--install]
 *   npm run sdk:adopt -- --project <dir> --version 0.2.0 --pkgs dev-console --adapter src/dev/adapter.ts --scripts inspect,audit [--apply] [--install]
 *   npm run sdk:upgrade -- --project <dir> [--version 0.2.0] [--dry-run] [--install]
 *   npm run sdk:sync-skills -- --project <dir> [--dry-run]
 *   npm run sdk:link -- --project <dir> --pkgs plugin-runtime,plugin-audio
 *   npm run sdk:unlink -- --project <dir> --version 0.2.0 [--dry-run]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { applyProject, digest, externalDirectory, readProject } from './sdkProject.mjs';
import { syncSkillFiles } from './sdkSkills.mjs';
import { discoverExternalAdapterManifest } from './workspaceAdapters.mjs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packLocalSdk } from './pack-local-sdk.mjs';

const SKILL_NAMES = ['game-design', 'pixel-art', 'pixelfx', 'local-art'];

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

function loadReleaseManifest(repoRoot, version, releaseRoot) {
  if (version !== undefined && !/^[0-9][\w.+-]*$/.test(version)) throw new Error('Invalid --version');
  const root = resolve(releaseRoot ?? join(repoRoot, '.local', 'sdk-releases'));
  const path = version ? join(root, version, 'manifest.json') : join(root, 'latest.json');
  if (!existsSync(path)) throw new Error(`Missing SDK release: ${path}. Use sdk:pack explicitly.`);
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  if (manifest.schemaVersion !== 1 || !manifest.packages || !manifest.version || (version && manifest.version !== version)) {
    throw new Error(`Invalid SDK release: ${path}`);
  }
  return manifest;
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
    if (entry.name !== name || entry.version !== manifest.version || !existsSync(entry.tarball) ||
        digest(readFileSync(entry.tarball)) !== entry.sha256) throw new Error(`Missing or invalid SDK tarball: ${name}`);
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

export function syncSkillsToProject(repoRoot, projectDir, { dryRun = false } = {}) {
  const target = externalDirectory(repoRoot, projectDir);
  let frameworkCommit = null;
  if (!dryRun && existsSync(join(repoRoot, '.git'))) {
    frameworkCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  }
  return syncSkillFiles(repoRoot, target, SKILL_NAMES, dryRun, { frameworkRoot: toPosix(resolve(repoRoot)), frameworkCommit });
}

function visualTools(root) {
  const pipeline = `${toPosix(root)}/tools/asset-pipelines`;
  const python = process.platform === 'win32' ? 'python' : 'python3';
  return {
    'gk:art': `python "${pipeline}/local_art.py"`,
    'gk:pixel-b': `${python} "${pipeline}/pixel-b/render.py"`,
    'gk:pixel-studio': `node "${pipeline}/pixel-studio/serve.mjs"`,
    'gk:prepare-sprite': `${python} "${pipeline}/unify_2d_assets.py"`,
    'gk:audit-visual': `${python} "${pipeline}/audit_visual_readability.py"`,
  };
}

function gameScripts(repoRoot, slug) {
  const root = toPosix(repoRoot);
  const cli = `node "${root}/scripts/game-kit.mjs" --project .`;
  return {
    'gk:inspect': `${cli} inspect`,
    'gk:execute': `${cli} execute --game ${slug}`,
    'gk:replay': `${cli} replay run --game ${slug}`,
    'gk:audit': `${cli} audit --game ${slug}`,
    'gk:upgrade': `node "${root}/scripts/game-kit-sdk.mjs" upgrade --project .`,
    'gk:sync-skills': `node "${root}/scripts/game-kit-sdk.mjs" sync-skills --project .`,
    'gk:pxl': `node "${root}/tools/asset-pipelines/pxl_cli.mjs"`,
    'gk:pixelfx': `node "${root}/tools/asset-pipelines/pixelfx_cli.mjs"`,
    'gk:pixel-audit': `node "${root}/tools/asset-pipelines/audit_pixel_craft.mjs"`,
    'gk:forge-pixel': `python "${root}/tools/asset-pipelines/forge_hd_pixel.py"`,
    'gk:compile-bible': `python "${root}/tools/asset-pipelines/compile_visual_bible.py"`,
    ...visualTools(repoRoot),
    'gk:audit-ui': `node --experimental-strip-types "${root}/scripts/audit-ui.mjs"`,
  };
}

function installDependencies(projectDir) {
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  execFileSync(npmBin, ['install', '--prefer-offline', '--no-audit', '--no-fund', '--ignore-scripts', '--package-lock=true'], {
    cwd: projectDir, stdio: ['ignore', 2, 2], shell: process.platform === 'win32', env: cleanNpmEnv(),
  });
}

export async function initExternalGame(options) {
  const repoRoot = resolve(options.repoRoot);
  const targetDir = resolve(options.targetDir);
  if (existsSync(targetDir) && existsSync(join(targetDir, 'package.json'))) {
    throw new Error(`Target project already contains package.json: ${targetDir}`);
  }

  const slug = toSlug(options.slug ?? basename(targetDir));
  const title = options.title?.trim() || toTitleCase(slug);
  const manifest = loadReleaseManifest(repoRoot, options.version, options.releaseRoot);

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
    if (peers.three) {
      dependencies.three = peers.three;
      devDependencies['@types/three'] = peers.three;
    }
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
      ...gameScripts(repoRoot, slug),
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
- For local ComfyUI edits, read \`.agents/skills/local-art/SKILL.md\` and run \`npm run gk:art -- --help\` from the game root. Keep originals and compare one candidate in the same scene at gameplay size before replacing assets.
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

const kitNames = group => Object.keys(group ?? {}).filter(name => name.startsWith('@game-kit/'));
const packageNames = tokens => [...new Set((tokens ?? []).map(normalizePkgName).filter(Boolean))];

function installedAtRelease(project, packages, version) {
  const { projectDir, pkg } = project;
  const lock = ['npm-shrinkwrap.json', 'package-lock.json'].map(name => join(projectDir, name)).find(existsSync);
  if (!lock) return false;
  const locked = JSON.parse(readFileSync(lock, 'utf8')).packages;
  return packages.every(name => {
    const entry = locked?.[`node_modules/${name}`];
    const path = join(projectDir, 'node_modules', name, 'package.json');
    return entry?.version === version && entry.resolved?.startsWith('file:') &&
      resolve(projectDir, entry.resolved.slice(5)) === resolve(pkg.overrides[name].slice(5)) && existsSync(path) &&
      JSON.parse(readFileSync(path, 'utf8')).version === version;
  });
}

function projectUpdate(project, operation, options) {
  const { pkg, meta, projectDir } = project;
  const changes = [], conflicts = [];
  const dryRun = Boolean(options.dryRun || (operation === 'adopt' && !options.apply));
  let packageChanged = false, metaChanged = false;
  function set(group, key, value, replace = false) {
    const target = group === 'meta' ? meta : (pkg[group] ??= {});
    const field = group === 'meta' ? `.game-kit.json#${key}` : `package.json#${group}.${key}`;
    if (isDeepStrictEqual(target[key], value)) return;
    const present = Object.hasOwn(target, key);
    if (present && !replace) {
      conflicts.push(field);
      return;
    }
    changes.push({ field, action: present ? 'update' : 'add', value });
    target[key] = value;
    if (group === 'meta') metaChanged = true;
    else packageChanged = true;
  }
  function finish(details) {
    const willInstall = Boolean(options.install && !conflicts.length && (packageChanged || operation === 'link' ||
      !installedAtRelease(project, details.updatedPackages, details.toVersion)));
    const result = { operation, projectDir, dryRun, changes, conflicts, willInstall, ...details };
    if (dryRun) return result;
    if (conflicts.length) throw new Error(`Project conflicts; no changes written: ${conflicts.join(', ')}`);
    const backup = applyProject(project, { packageChanged, metaChanged, install: willInstall ? installDependencies : undefined });
    return { ...result, backup, installed: willInstall };
  }
  return { set, finish, conflicts };
}

function selectAdoption(project, options, update) {
  const { pkg, meta, projectDir } = project;
  const slug = options.slug ?? pkg.gameKit?.id ?? meta.slug ?? toSlug(basename(projectDir));
  if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) throw new Error('Invalid game ID (--slug)');
  const choices = gameScripts(resolve(options.repoRoot), slug);
  const scripts = (options.scripts ?? []).map(name => name.startsWith('gk:') ? name : `gk:${name}`);
  for (const key of scripts) {
    if (!Object.hasOwn(choices, key)) throw new Error(`Unknown --scripts entry: ${key}`);
    update.set('scripts', key, choices[key]);
  }
  if (options.adapter !== undefined || pkg.gameKit?.devAdapter || scripts.some(s => ['gk:audit', 'gk:inspect', 'gk:execute', 'gk:replay'].includes(s))) {
    const devAdapter = options.adapter ?? pkg.gameKit?.devAdapter ?? 'src/dev/adapter.ts';
    if (!discoverExternalAdapterManifest(projectDir, { id: slug, devAdapter }).length) {
      throw new Error(`Missing project adapter: ${devAdapter}. Supply --adapter or omit inspect/audit.`);
    }
    update.set('gameKit', 'devAdapter', devAdapter);
  }
  update.set('gameKit', 'id', slug);
  update.set('meta', 'slug', slug);
  update.set('meta', 'adopted', true);
}

function updatePackages(options, operation) {
  const repoRoot = resolve(options.repoRoot);
  const project = readProject(repoRoot, options.projectDir);
  const { pkg, meta } = project;
  const adopt = operation === 'adopt';
  if ((adopt || operation === 'unlink') && !options.version) throw new Error(`${operation} requires an explicit --version`);
  if (meta.linkedPackages?.length && operation !== 'unlink') throw new Error('Linked SDK packages: use unlink --version first');
  const manifest = loadReleaseManifest(repoRoot, options.version, options.releaseRoot);
  const fromVersion = meta.sdkVersion ?? 'unknown';
  const update = projectUpdate(project, operation, options);
  const runtime = packageNames(options.plugins);
  const dev = packageNames(options.pkgs);
  const direct = new Set([...kitNames(pkg.dependencies), ...kitNames(pkg.devDependencies)]);
  if (adopt) {
    if (!runtime.length && !dev.length && !direct.size) throw new Error('Select --pkgs for development or --plugins for runtime');
    selectAdoption(project, options, update);
    for (const name of [...runtime, ...dev]) direct.add(name);
  } else if (!direct.size) throw new Error('No SDK dependencies. Use sdk:adopt for an existing game.');
  const allPackages = resolveTransitiveGameKitPackages(manifest, [...direct]);
  const peers = {};
  for (const name of allPackages) {
    const artifact = manifest.packages[name];
    const spec = fileSpecifier(artifact.tarball);
    const prod = runtime.includes(name) || Object.hasOwn(pkg.dependencies ?? {}, name);
    const development = dev.includes(name) || Object.hasOwn(pkg.devDependencies ?? {}, name);
    if ((prod && development) || Object.hasOwn(pkg.optionalDependencies ?? {}, name) || Object.hasOwn(pkg.peerDependencies ?? {}, name)) {
      update.conflicts.push(`Conflicting dependency groups: ${name}`);
    }
    if (prod || development) update.set(prod ? 'dependencies' : 'devDependencies', name, spec, !adopt);
    update.set('overrides', name, spec, !adopt);
    Object.assign(peers, artifact.peerDependencies);
  }
  for (const name of meta.linkedPackages ?? []) {
    if (!allPackages.includes(name)) update.conflicts.push(`Cannot restore undeclared linked package: ${name}`);
  }
  // Only an explicit scaffold upgrade adds missing tools. Adopted projects choose their scripts.
  if (operation === 'upgrade' && !meta.adopted) {
    for (const [key, value] of Object.entries(visualTools(repoRoot))) {
      if (!Object.hasOwn(pkg.scripts ?? {}, key)) update.set('scripts', key, value);
    }
  }
  for (const [key, value] of Object.entries({ schemaVersion: 1, frameworkRoot: toPosix(repoRoot), sdkVersion: manifest.version,
    releaseDir: manifest.releaseDir, frameworkCommit: manifest.gitCommit, linkedPackages: [] })) {
    update.set('meta', key, value, !adopt && key !== 'schemaVersion');
  }
  return update.finish({ fromVersion, toVersion: manifest.version, updatedPackages: allPackages, peers });
}

export function adoptExternalGame(options) {
  return updatePackages(options, 'adopt');
}

export async function upgradeExternalGame(options) {
  return updatePackages(options, 'upgrade');
}

export function unlinkExternalGame(options) {
  return updatePackages(options, 'unlink');
}

export async function linkExternalGamePackages(options) {
  const repoRoot = resolve(options.repoRoot);
  const project = readProject(repoRoot, options.projectDir);
  const { pkg, meta } = project;
  const normalized = packageNames(options.pkgs);
  if (!normalized.length) throw new Error('Specify --pkgs core,plugin-runtime,... to link');
  for (const name of normalized) {
    if (!pkg.dependencies?.[name] && !pkg.devDependencies?.[name] && !pkg.overrides?.[name]) {
      throw new Error(`Cannot link an undeclared package: ${name}`);
    }
  }
  // A new development build must not overwrite another project's pin or a rollback artifact.
  const links = join(repoRoot, '.local', 'sdk-dev-links');
  mkdirSync(links, { recursive: true });
  const manifest = await packLocalSdk({ repoRoot, only: normalized, version: '0.0.0-dev',
    outRoot: mkdtempSync(join(links, 'build-')) });
  const update = projectUpdate(project, 'link', options);
  for (const name of normalized) {
    const entry = manifest.packages[name];
    if (!entry) throw new Error(`Package ${name} was not built`);
    const spec = fileSpecifier(entry.tarball);
    for (const group of ['overrides', 'dependencies', 'devDependencies']) {
      if (group === 'overrides' || pkg[group]?.[name]) update.set(group, name, spec, true);
    }
  }
  const linked = [...new Set([...(meta.linkedPackages ?? []), ...normalized])];
  update.set('meta', 'linkedPackages', linked, true);
  return update.finish({ linked });
}

function parseCli(argv) {
  const [command, ...args] = argv;
  const flags = {
    init: ['slug', 'title', 'plugins', 'version', 'install', 'release-root'],
    adopt: ['slug', 'adapter', 'scripts', 'pkgs', 'plugins', 'version', 'apply', 'dry-run', 'install', 'release-root'],
    upgrade: ['version', 'dry-run', 'install', 'release-root'],
    unlink: ['version', 'dry-run', 'install', 'release-root'],
    link: ['pkgs', 'install'],
    'sync-skills': ['dry-run'],
  };
  if (!Object.hasOwn(flags, command)) throw new Error(`Expected one of: ${Object.keys(flags).join(', ')}`);
  const options = { project: { type: 'string' } };
  for (const name of flags[command]) options[name] = { type: ['apply', 'dry-run', 'install'].includes(name) ? 'boolean' : 'string' };
  const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
  if (positionals.length > 1 || (values.project && positionals.length) || (values.apply && values['dry-run'])) throw new Error('Conflicting arguments');
  const projectDir = values.project ?? positionals[0];
  if (!projectDir) throw new Error('Specify --project <dir>');
  const opts = { projectDir, targetDir: projectDir, dryRun: values['dry-run'], releaseRoot: values['release-root'],
    apply: values.apply, install: values.install, version: values.version, slug: values.slug, title: values.title, adapter: values.adapter };
  for (const name of ['pkgs', 'plugins', 'scripts']) {
    if (values[name] !== undefined) opts[name] = values[name].split(',').map(value => value.trim()).filter(Boolean);
  }
  return { command, opts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const { command, opts } = parseCli(process.argv.slice(2));
    const commands = { init: initExternalGame, adopt: adoptExternalGame, upgrade: upgradeExternalGame,
      link: linkExternalGamePackages, unlink: unlinkExternalGame };
    const result = command === 'sync-skills' ? syncSkillsToProject(repoRoot, opts.projectDir, opts)
      : await commands[command]({ repoRoot, ...opts });
    console.log(JSON.stringify(result, null, 2));
    if (result.conflicts?.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
