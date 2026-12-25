import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = resolve(import.meta.dirname, '../..');
export const VENDOR_DIR = join(REPO_ROOT, 'packages/plugin-pixelfx/vendor');
export const pin = JSON.parse(readFileSync(join(VENDOR_DIR, 'UPSTREAM_PIN.json'), 'utf8'));
const coreFolder = `core-${pin.commitSha.slice(0, 12)}`;
const notices = ['LICENSE', 'NOTICE.md', 'UPSTREAM_PIN.json'];
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const fileHash = (path) => sha256(readFileSync(path));
export const posixRelative = (root, path) => relative(root, path).split(sep).join('/');

// An explicit root may itself be a link. Never follow links below it, including
// dangling output links that would otherwise write outside the project.
export function projectPath(root, path, recorded = false) {
  if (!root) return resolve(path);
  const absolute = resolve(root, path);
  const rel = relative(root, absolute);
  if (!path || isAbsolute(rel) || rel === '..' || rel.startsWith(`..${sep}`) || /[:\\\0]/.test(rel.split(sep).join('/')) ||
      (recorded && (!rel || posixRelative(root, absolute) !== path))) {
    throw new Error(`Invalid project path: ${path}`);
  }
  let parent = root;
  for (const part of rel.split(sep)) {
    parent = join(parent, part);
    if (lstatSync(parent, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`Project path contains link: ${path}`);
  }
  return absolute;
}

export function projectRoot(path) {
  if (!path) throw new Error('Expected --project <directory>');
  const root = realpathSync(path);
  if (!lstatSync(root).isDirectory()) throw new Error(`Not a project directory: ${path}`);
  return root;
}

// Keep one immutable, licensed copy per upstream revision, alongside the art.
// No package-manager install, machine-local checkout path or SDK import needed.
export function installAuthoringCore(root, outDir) {
  const core = projectPath(root, join(outDir, coreFolder));
  mkdirSync(core, { recursive: true });
  function install(path, data) {
    projectPath(root, path);
    if (!lstatSync(path, { throwIfNoEntry: false })) writeFileSync(path, data, { flag: 'wx' });
    else if (!readFileSync(path).equals(data)) throw new Error(`Authoring dependency differs; refusing to overwrite: ${path}`);
  }
  const pkg = projectPath(root, join(outDir, 'package.json'));
  if (!lstatSync(pkg, { throwIfNoEntry: false })) install(pkg, Buffer.from('{"type":"module"}\n'));
  else if (JSON.parse(readFileSync(pkg, 'utf8')).type !== 'module') throw new Error(`Expected ESM scope: ${pkg}`);
  for (const name of notices) install(join(core, name), readFileSync(join(VENDOR_DIR, name)));
  const src = join(VENDOR_DIR, 'src/core');
  for (const name of readdirSync(src)) {
    if (name.endsWith('.js')) install(join(core, name), readFileSync(join(src, name)));
  }
  return `./${coreFolder}/index.js`;
}

// Capture the files Node actually resolved, not regex guesses about imports.
// This is for explicitly trusted project code, NOT a sandbox.
export async function importEffect(file, root, dependencies) {
  const revision = `?pixelfx=${process.hrtime.bigint()}`;
  const url = `${pathToFileURL(file).href}${revision}`;
  if (!root) return import(url);
  if (!nodeModule.registerHooks) throw new Error('Project effect dependency tracking requires Node >= 22.15');
  const modules = new Set([url]);
  const record = (path) => {
    projectPath(root, path);
    if (dependencies) dependencies[posixRelative(root, path)] ??= fileHash(path);
  };
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context);
      if (modules.has(context.parentURL) && !result.url.startsWith('node:')) {
        if (!specifier.startsWith('./') && !specifier.startsWith('../')) throw new Error(`Expected relative project import: ${specifier}`);
        const path = fileURLToPath(result.url);
        projectPath(root, fileURLToPath(new URL(specifier, context.parentURL)));
        // Force a fresh graph on repeated in-process exports, including transitive imports.
        result.url = `${pathToFileURL(path).href}${revision}`;
        if (modules.has(result.url)) return result;
        record(path);
        modules.add(result.url);
        if (dependencies && /[/\\]core-[a-f0-9]{12}[/\\]index\.js$/.test(path)) {
          for (const name of notices) record(join(dirname(path), name));
          record(join(dirname(path), '../package.json'));
        }
      }
      return result;
    },
  });
  try {
    return await import(url);
  } finally {
    hooks.deregister();
  }
}
