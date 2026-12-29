import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

function isInside(dir, path) {
  const rel = relative(dir, path);
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** Discover both convention-based and explicitly configured adapter modules. */
export function discoverWorkspaceAdapterManifests(repoRoot) {
  const found = [];
  const ids = new Set();
  for (const parent of ['games', 'experiments']) {
    const base = resolve(repoRoot, parent);
    if (!existsSync(base)) continue;
    const packages = readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const name of packages) {
      const packageDir = join(base, name);
      const packageJson = join(packageDir, 'package.json');
      const config = existsSync(packageJson) ? JSON.parse(readFileSync(packageJson, 'utf8')).gameKit : undefined;
      const id = config?.id ?? name;
      const entry = config?.devAdapter ?? 'src/dev/adapter.ts';
      if (typeof entry !== 'string' || !entry.trim() || isAbsolute(entry)) {
        throw new Error(`${packageJson}: gameKit.devAdapter must be a package-relative path`);
      }
      const file = resolve(packageDir, entry);
      if (!config?.devAdapter && !existsSync(file)) continue;
      if (!isInside(packageDir, file) || !statSync(file, { throwIfNoEntry: false })?.isFile() ||
          !isInside(realpathSync(packageDir), realpathSync(file))) {
        throw new Error(`${packageJson}: adapter must be a file inside its package: ${entry}`);
      }
      if (typeof id !== 'string' || !id.trim()) throw new Error(`${packageJson}: invalid gameKit.id`);
      if (ids.has(id)) throw new Error(`Duplicate game adapter id "${id}" in ${packageDir}`);
      ids.add(id);
      found.push({ id, packageDir: packageDir.replaceAll('\\', '/'), devAdapterEntry: file.replaceAll('\\', '/') });
    }
  }
  return found;
}

/** Discover a single adapter manifest from an external standalone game directory outside the framework repo. */
export function discoverExternalAdapterManifest(projectDir, gameKit) {
  const packageDir = resolve(projectDir);
  if (!existsSync(packageDir)) {
    throw new Error(`External game directory not found: ${packageDir}`);
  }
  const packageJson = join(packageDir, 'package.json');
  const config = gameKit ?? (existsSync(packageJson) ? JSON.parse(readFileSync(packageJson, 'utf8')).gameKit : undefined);
  const fallbackName = packageDir.replaceAll('\\', '/').split('/').filter(Boolean).pop() ?? 'external-game';
  const id = config?.id ?? fallbackName;
  const entry = config?.devAdapter ?? 'src/dev/adapter.ts';
  if (typeof entry !== 'string' || !entry.trim() || isAbsolute(entry)) {
    throw new Error(`${packageJson}: gameKit.devAdapter must be a package-relative path`);
  }
  const file = resolve(packageDir, entry);
  if (!existsSync(file)) return [];
  if (!isInside(packageDir, file) || !statSync(file, { throwIfNoEntry: false })?.isFile() ||
      !isInside(realpathSync(packageDir), realpathSync(file))) {
    throw new Error(`${packageJson}: adapter must be a file inside its package: ${entry}`);
  }
  if (typeof id !== 'string' || !id.trim()) throw new Error(`${packageJson}: invalid gameKit.id`);
  return [{ id, packageDir: packageDir.replaceAll('\\', '/'), devAdapterEntry: file.replaceAll('\\', '/') }];
}

export const adapterRegistryId = 'virtual:game-kit-adapters';

/** Generate static imports so both Vitest and esbuild resolve the same synchronous factory registry. */
export function renderAdapterRegistry(manifests) {
  const imports = manifests.map(({ devAdapterEntry }, i) =>
    `import * as adapter${i} from ${JSON.stringify(devAdapterEntry)};`);
  const entries = manifests.map(({ id, packageDir }, i) =>
    `{ id: ${JSON.stringify(id)}, packageDir: ${JSON.stringify(packageDir)}, exports: adapter${i} }`);
  return `${imports.join('\n')}\nexport const registry = [${entries.join(',\n')}];`;
}
