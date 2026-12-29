import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  adapterRegistryId,
  discoverExternalAdapterManifest,
  discoverWorkspaceAdapterManifests,
  renderAdapterRegistry,
} from './workspaceAdapters.mjs';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

function stamp(path) {
  const stat = statSync(path, { throwIfNoEntry: false });
  return stat && `${stat.mtimeMs}:${stat.size}`;
}

function canReuse(cacheFile, signature) {
  if (process.env.GAME_KIT_REBUILD === '1') return false;
  let cache;
  try {
    cache = JSON.parse(readFileSync(cacheFile, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT' || err instanceof SyntaxError) return false;
    throw err;
  }
  return cache.signature === signature && cache.files.every(([path, saved]) => saved === stamp(path));
}

function publish(path, content) {
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, content);
  renameSync(temp, path);
}

function registryPlugin(source) {
  return {
    name: 'game-kit-adapters',
    setup(build) {
      build.onResolve({ filter: new RegExp(`^${adapterRegistryId}$`) }, () => ({
        path: 'registry', namespace: 'game-kit',
      }));
      build.onLoad({ filter: /.*/, namespace: 'game-kit' }, () => ({
        contents: source, resolveDir: build.initialOptions.absWorkingDir,
      }));
    },
  };
}

/** Discover new entries shallowly, then check only the files used in this transport's last bundle. */
export async function prepareGameKitBundle(repoRoot, transport, game, projectDir, installedAdapter) {
  const entry = transport === 'selector' ? join(repoRoot, 'scripts', 'selectorEntry.ts')
    : transport === 'bench' ? join(repoRoot, 'scripts', 'bench-game-tools.mjs')
    : transport === 'generation' ? join(repoRoot, 'experiments', 'generation', 'run.mjs')
    : transport === 'calibrate' ? join(repoRoot, 'packages', 'fun-calibration', 'src', 'bin.ts')
    : transport === 'calibrate-experience' ? join(repoRoot, 'scripts', 'calibrate-experience.ts')
    : transport === 'personas' ? join(repoRoot, 'packages', 'sim-tools', 'src', 'personas', 'index.ts')
    : transport === 'api' ? join(repoRoot, 'packages', 'game-cli', 'src', 'index.ts')
    : join(repoRoot, 'packages', `game-${transport}`, 'src', 'bin.ts');
  const cacheDir = join(repoRoot, 'node_modules', '.cache', 'game-kit-cli');
  // Validate all manifest IDs, but do not import unrelated gameplay into a single-game process.
  const manifests = transport === 'selector' ? [] : projectDir
    ? discoverExternalAdapterManifest(projectDir)
    : discoverWorkspaceAdapterManifests(repoRoot);
  const selected = game ? manifests.filter(entry => entry.id === game) : manifests;
  // The audit tool remains local. A prebundled consumer must already resolve every game dependency itself.
  if (installedAdapter) {
    if (!projectDir || selected.length !== 1 || transport !== 'api') throw new Error('Expected a single external API adapter');
    const file = join(cacheDir, `installed-${createHash('sha256').update(installedAdapter).digest('hex')}.mjs`);
    mkdirSync(cacheDir, { recursive: true });
    publish(file, installedAdapter);
    selected[0].devAdapterEntry = file.replaceAll('\\', '/');
  }
  const scopeKey = projectDir ? `ext:${resolve(projectDir)}:${game ?? '*'}${installedAdapter ? ':installed' : ''}` : game ?? '';
  const scope = !scopeKey ? '' : selected.length ? '-' + createHash('sha256').update(scopeKey).digest('hex').slice(0, 24) : '-missing';
  const outFile = join(cacheDir, transport + scope + '.mjs');
  const cacheFile = outFile + '.json';
  const source = renderAdapterRegistry(selected);
  const aliases = discoverWorkspaceAliases(repoRoot);
  const signature = JSON.stringify([source, aliases]);
  if (canReuse(cacheFile, signature)) return outFile;

  const { build } = await import('esbuild');
  const result = await build({
    absWorkingDir: repoRoot,
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    packages: 'external',
    alias: aliases,
    plugins: [registryPlugin(source)],
    metafile: true,
    write: false,
  });
  const inputs = Object.keys(result.metafile.inputs)
    .filter((input) => input !== 'game-kit:registry')
    .map((input) => resolve(repoRoot, input));
  mkdirSync(cacheDir, { recursive: true });
  publish(outFile, result.outputFiles[0].contents);
  inputs.push(outFile, fileURLToPath(import.meta.url));
  const files = inputs.map((path) => [path, stamp(path)]);
  publish(cacheFile, JSON.stringify({ signature, files }));
  return outFile;
}
