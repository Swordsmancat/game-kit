/**
 * Scaffolds a standalone game project from `templates/starter-game` under `games/<slug>/`
 * (or a custom `--out <dir>`), reusing `scripts/workspaceAliases.mjs` with zero manual edits
 * to `tsconfig.paths.json` or root `package.json`.
 *
 * Usage:
 *     npm run new:game -- <kebab-case-slug> [--title "My Game"] [--app-id "com.studio.mygame"] [--dev-tools]
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const COPY_FILES = [
  'index.html',
  'src/main.ts',
  'src/core/state.ts',
  'src/core/actions.ts',
  'src/core/rewards.json',
  'electron/main.ts',
  'electron/preload.ts',
  'e2e/smoke.spec.ts',
];

function toTitleCase(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function computeDevPort(slug) {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i += 1) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return 5200 + (hash % 500);
}

function toPosixRelative(fromDir, toPath) {
  const rel = relative(fromDir, toPath).replace(/\\/g, '/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

// Keep one copy of the starter UI. Fail before creating a project if its integration points move.
function withDevTools(source) {
  let main = source.replaceAll('\r\n', '\n');
  const replace = (anchor, replacement) => {
    if (main.indexOf(anchor) < 0 || main.indexOf(anchor) !== main.lastIndexOf(anchor)) {
      throw new Error(`Expected one starter main.ts integration point: ${anchor}`);
    }
    main = main.replace(anchor, replacement);
  };
  replace('  createGameHost,', '  createGameHost,\n  createMemoryStorage,');
  replace('const settingsStore =', `const liveMode = import.meta.env.DEV && new URLSearchParams(location.search).get('gameKitDev') === '1';
const sandbox = liveMode ? createMemoryStorage() : undefined;
const settingsStore =`);
  replace('  key: SETTINGS_STORAGE_KEY,', `  key: SETTINGS_STORAGE_KEY,
  getStorage: sandbox && (() => sandbox),`);
  replace('createGameHost({ appId: GAME_APP_ID })', 'createGameHost({ appId: GAME_APP_ID, storage: sandbox })');
  replace('  const dispatch =', '  let dispatch =');
  replace('\n  render();\n}', `
  if (liveMode) {
    const [{ createLiveBridge }, { createStarterDevAdapter }] = await Promise.all([
      import('@game-kit/plugin-dev-workbench'),
      import('./dev/adapter'),
    ]);
    const bridge = createLiveBridge({
      adapter: createStarterDevAdapter(),
      setPaused(paused) { root.inert = paused; },
      present(state, events, restored) {
        gameState = state;
        actionEventCount = restored ? 0 : actionEventCount + events.length;
        render();
      },
    });
    dispatch = bridge.dispatch;
  } else {
    render();
  }
}`);
  return main;
}

/**
 * Generates an isolated game project from `templates/starter-game`.
 * Returns the resolved output directory and generated identifiers.
 */
export function scaffoldNewGame(options) {
  const repoRoot = resolve(options.repoRoot);
  const slug = String(options.slug ?? '').trim();
  if (!/^[a-z][a-z0-9-]*$/.test(slug)) {
    throw new Error(`Invalid game slug "${slug}". Use kebab-case (e.g. "ember-tactics").`);
  }

  const templateDir = join(repoRoot, 'templates', 'starter-game');
  if (!existsSync(templateDir)) {
    throw new Error(`Template directory not found: ${templateDir}`);
  }

  const targetDir = resolve(options.targetDir ?? join(repoRoot, 'games', slug));
  if (existsSync(targetDir)) {
    throw new Error(`Target game directory already exists: ${targetDir}`);
  }

  const title = options.title?.trim() || toTitleCase(slug);
  const compactSlug = slug.replace(/-/g, '');
  const appId = options.appId?.trim() || `com.gamekit.${compactSlug}`;
  const packageName = options.packageName?.trim() || `@game-kit/${slug}`;
  const settingsKey = `${slug}.settings.v1`;
  const saveKey = `${slug}.save.v1`;
  const devPort = computeDevPort(slug);
  const devMain = options.devTools && withDevTools(readFileSync(join(templateDir, 'src/main.ts'), 'utf8'));

  mkdirSync(targetDir, { recursive: true });
  for (const relFile of COPY_FILES) {
    const src = join(templateDir, relFile);
    const dst = join(targetDir, relFile);
    mkdirSync(dirname(dst), { recursive: true });
    if (devMain && relFile === 'src/main.ts') writeFileSync(dst, devMain, 'utf8');
    else cpSync(src, dst);
  }
  mkdirSync(join(targetDir, 'scripts'), { recursive: true });

  // Update index.html title
  const indexHtmlPath = join(targetDir, 'index.html');
  const indexHtml = readFileSync(indexHtmlPath, 'utf8').replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  writeFileSync(indexHtmlPath, indexHtml, 'utf8');

  // Isolated package.json
  const tplPkg = JSON.parse(readFileSync(join(templateDir, 'package.json'), 'utf8'));
  const gamePkg = {
    ...tplPkg,
    name: packageName,
  };
  if (options.devTools) {
    gamePkg.gameKit = { id: slug };
    const cli = `node "${toPosixRelative(targetDir, join(repoRoot, 'scripts/game-kit.mjs'))}" --project .`;
    gamePkg.scripts['gk:content'] = `${cli} content`;
    gamePkg.scripts['gk:verify'] = `${cli} content verify`;
    gamePkg.scripts['gk:execute'] = `${cli} execute --game ${slug}`;
    gamePkg.devDependencies = { ...tplPkg.devDependencies };
    for (const plugin of ['plugin-dev-console', 'plugin-dev-workbench']) {
      const pkg = JSON.parse(readFileSync(join(repoRoot, 'packages', plugin, 'package.json'), 'utf8'));
      gamePkg.devDependencies[pkg.name] = pkg.version;
    }
    mkdirSync(join(targetDir, 'src/dev'));
    cpSync(join(import.meta.dirname, 'new-game/adapter.ts.template'), join(targetDir, 'src/dev/adapter.ts'));
  }
  writeFileSync(join(targetDir, 'package.json'), `${JSON.stringify(gamePkg, null, 2)}
`, 'utf8');

  // Isolated gameConfig.ts (appId, title, storage keys, desktop slots)
  const gameConfigContent = `/** Shared constants imported by both the renderer and the Electron desktop host. */
${options.devTools ? `export const GAME_ID = '${slug}';\n` : ''}export const GAME_APP_ID = ${JSON.stringify(appId)};
export const GAME_TITLE = ${JSON.stringify(title)};
export const SETTINGS_STORAGE_KEY = '${settingsKey}';
export const SAVE_STORAGE_KEY = '${saveKey}';

export const DESKTOP_STORAGE_SLOTS: Readonly<Record<string, string>> = {
  [SETTINGS_STORAGE_KEY]: 'settings.json',
  [SAVE_STORAGE_KEY]: 'save.json',
};
`;
  writeFileSync(join(targetDir, 'src', 'gameConfig.ts'), gameConfigContent, 'utf8');

  // Dynamic workspace alias Vite config pointing back to repoRoot
  const aliasesImport = toPosixRelative(targetDir, join(repoRoot, 'scripts', 'workspaceAliases.mjs'));
  const repoRelFromGame = toPosixRelative(targetDir, repoRoot);
  const viteConfigContent = `import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { discoverWorkspaceAliases } from '${aliasesImport}';

export default defineConfig({
  base: './',
  resolve: {
    alias: discoverWorkspaceAliases(resolve(import.meta.dirname, '${repoRelFromGame}')),
  },
});
`;
  writeFileSync(join(targetDir, 'vite.config.ts'), viteConfigContent, 'utf8');

  // Isolated build-electron.mjs
  const buildElectronContent = `import { buildElectronEntries } from '@game-kit/desktop-host/build';

const channel = process.argv.includes('--standalone') || process.env.GAME_KIT_CHANNEL === 'standalone'
  ? 'standalone'
  : 'steam';

console.log(\`[${slug}] building electron entries (channel=\${channel})\`);

await buildElectronEntries({
  outDir: process.env.GAME_KIT_ELECTRON_OUT,
  mainEntry: 'electron/main.ts',
  preloadEntry: 'electron/preload.ts',
  channel,
  external: channel === 'standalone' ? [] : ['steamworks-ffi-node', 'koffi'],
});
`;
  writeFileSync(join(targetDir, 'scripts', 'build-electron.mjs'), buildElectronContent, 'utf8');

  // TypeScript configs extending repo root base + generated paths
  const baseTsRel = toPosixRelative(targetDir, join(repoRoot, 'tsconfig.base.json'));
  const pathsTsRel = toPosixRelative(targetDir, join(repoRoot, 'tsconfig.paths.json'));

  writeFileSync(
    join(targetDir, 'tsconfig.core.json'),
    `${JSON.stringify(
      {
        extends: [baseTsRel, pathsTsRel],
        compilerOptions: { lib: ['ES2022'], types: ['node'] },
        include: ['src/core/**/*.ts'],
      },
      null,
      2,
    )}
`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'tsconfig.json'),
    `${JSON.stringify(
      {
        extends: [baseTsRel, pathsTsRel],
        compilerOptions: { lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: ['vite/client'] },
        include: ['src/**/*.ts'],
      },
      null,
      2,
    )}
`,
    'utf8',
  );
  writeFileSync(
    join(targetDir, 'tsconfig.electron.json'),
    `${JSON.stringify(
      {
        extends: [baseTsRel, pathsTsRel],
        compilerOptions: { types: ['node'] },
        include: ['electron/**/*.ts', 'src/gameConfig.ts'],
      },
      null,
      2,
    )}
`,
    'utf8',
  );

  // Playwright config with deterministic non-colliding port
  const playwrightConfig = readFileSync(join(templateDir, 'playwright.config.ts'), 'utf8').replace(
    /const PORT = \d+;/,
    `const PORT = ${devPort};`,
  );
  writeFileSync(join(targetDir, 'playwright.config.ts'), playwrightConfig, 'utf8');

  return {
    slug,
    title,
    appId,
    packageName,
    settingsKey,
    saveKey,
    devPort,
    targetDir,
  };
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  let slug = '';
  let title;
  let appId;
  let targetDir;
  let devTools = false;
  for (let i = 0; i < args.length; i += 1) {
    const tok = args[i];
    if (tok === '--title') {
      title = args[++i];
    } else if (tok === '--app-id') {
      appId = args[++i];
    } else if (tok === '--out') {
      targetDir = args[++i];
    } else if (tok === '--dev-tools') {
      devTools = true;
    } else if (!tok.startsWith('-') && !slug) {
      slug = tok;
    }
  }
  return { slug, title, appId, targetDir, devTools };
}

function runCli() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const parsed = parseCliArgs(process.argv);
  if (!parsed.slug) {
    console.error('Usage: npm run new:game -- <kebab-case-slug> [--title "My Game"] [--app-id "com.studio.mygame"] [--out <dir>] [--dev-tools]');
    process.exit(1);
  }
  const res = scaffoldNewGame({ repoRoot, ...parsed });
  console.log(`[new:game] Created ${res.packageName} at ${res.targetDir}`);
  console.log(`[new:game] appId=${res.appId}, settingsKey=${res.settingsKey}, saveKey=${res.saveKey}, port=${res.devPort}`);
  console.log('[new:game] Automatically covered by npm run check. Run npm install if linking workspace scripts.');
  console.log('[new:game] Edit rewards/roll in src/core/rewards.json.');
  if (parsed.devTools) {
    console.log(`[new:game] Start Vite in the game directory and open /?gameKitDev=1 (paused). Adapter id: ${res.slug}`);
    console.log('[new:game] In the game directory, run npm run gk:content -- guide rewards roll or npm run gk:verify after editing a tracked project.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli();
}
