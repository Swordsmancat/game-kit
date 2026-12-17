/**
 * Scaffolds a new opt-in plugin under `packages/plugin-<name>/` following game-kit's
 * strict pure/runtime separation, then regenerates `tsconfig.paths.json`.
 *
 * Usage:
 *     npm run new:plugin -- route-map
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const rawName = process.argv[2]?.trim();
if (!rawName || !/^[a-z][a-z0-9-]*$/.test(rawName)) {
  console.error('Usage: npm run new:plugin -- <kebab-case-name>');
  process.exit(1);
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folderName = rawName.startsWith('plugin-') ? rawName : `plugin-${rawName}`;
const shortId = folderName.replace(/^plugin-/, '');
const pascal = shortId
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join('');
const upper = shortId.replace(/-/g, '_').toUpperCase();
const pkgDir = join(repoRoot, 'packages', folderName);

if (existsSync(pkgDir)) {
  console.error(`Package already exists: ${pkgDir}`);
  process.exit(1);
}

mkdirSync(join(pkgDir, 'src'), { recursive: true });

writeFileSync(
  join(pkgDir, 'package.json'),
  `${JSON.stringify(
    {
      name: `@game-kit/${folderName}`,
      version: '0.1.0',
      private: true,
      type: 'module',
      description: `Opt-in ${shortId} plugin for @game-kit/core.`,
      exports: {
        '.': './src/index.ts',
        './pure': './src/pure.ts',
      },
      dependencies: {
        '@game-kit/core': '0.1.0',
      },
    },
    null,
    2,
  )}\n`,
  'utf8',
);

writeFileSync(
  join(pkgDir, 'tsconfig.json'),
  `${JSON.stringify(
    {
      extends: ['../../tsconfig.base.json', '../../tsconfig.paths.json'],
      compilerOptions: {
        types: ['node'],
      },
      include: ['src/**/*.ts'],
    },
    null,
    2,
  )}\n`,
  'utf8',
);

writeFileSync(
  join(pkgDir, 'src', 'pure.ts'),
  `/** Pure, zero-DOM/zero-Electron logic for @game-kit/${folderName}. */\n\nexport interface ${pascal}Options {\n  readonly enabled?: boolean;\n}\n`,
  'utf8',
);

writeFileSync(
  join(pkgDir, 'src', 'plugin.ts'),
  `import { createServiceToken, type GamePlugin } from '@game-kit/core';\nimport type { ${pascal}Options } from './pure';\n\nexport const ${upper}_PLUGIN_ID = '${shortId}';\n\nexport interface ${pascal}Service {\n  readonly enabled: boolean;\n}\n\nexport const ${upper}_SERVICE = createServiceToken<${pascal}Service>('${shortId}');\n\nexport function create${pascal}Plugin(options: ${pascal}Options = {}): GamePlugin {\n  return {\n    id: ${upper}_PLUGIN_ID,\n    setup(ctx) {\n      ctx.provide(${upper}_SERVICE, {\n        enabled: options.enabled !== false,\n      });\n    },\n  };\n}\n`,
  'utf8',
);

writeFileSync(
  join(pkgDir, 'src', 'index.ts'),
  `export * from './pure';\nexport {\n  ${upper}_PLUGIN_ID,\n  ${upper}_SERVICE,\n  create${pascal}Plugin,\n  type ${pascal}Service,\n} from './plugin';\n`,
  'utf8',
);

execFileSync(process.execPath, [join(repoRoot, 'scripts', 'sync-workspace-paths.mjs')], { stdio: 'inherit' });
console.log(`[new:plugin] Created packages/${folderName}. It is automatically included in npm run check (typecheck + boundaries). Run npm install to link workspace.`);
