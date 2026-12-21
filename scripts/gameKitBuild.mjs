import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adapterRegistryId, discoverWorkspaceAdapterManifests, renderAdapterRegistry } from './workspaceAdapters.mjs';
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
export async function prepareGameKitBundle(repoRoot, transport) {
  const entry = transport === 'bench' ? join(repoRoot, 'scripts', 'bench-game-tools.mjs')
    : transport === 'generation' ? join(repoRoot, 'experiments', 'generation', 'run.mjs')
    : transport === 'calibrate' ? join(repoRoot, 'packages', 'fun-calibration', 'src', 'bin.ts')
    : transport === 'calibrate-experience' ? join(repoRoot, 'scripts', 'calibrate-experience.ts')
    : transport === 'api' ? join(repoRoot, 'packages', 'game-cli', 'src', 'index.ts')
    : join(repoRoot, 'packages', `game-${transport}`, 'src', 'bin.ts');
  const cacheDir = join(repoRoot, 'node_modules', '.cache', 'game-kit-cli');
  const outFile = join(cacheDir, `${transport}.mjs`);
  const cacheFile = `${outFile}.json`;
  const source = renderAdapterRegistry(discoverWorkspaceAdapterManifests(repoRoot));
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
