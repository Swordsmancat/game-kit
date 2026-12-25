import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

function inside(root, path) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

export function externalDirectory(repoRoot, directory) {
  if (!directory) throw new Error('Specify --project <existing game directory>');
  const project = realpathSync(directory);
  const framework = realpathSync(repoRoot);
  if (inside(framework, project) || inside(project, framework)) throw new Error('Select an independent project outside the framework');
  return project;
}

// All update targets are regular files. A junction in the backup or skills
// directory must not turn a project-local operation into a cross-project write.
export function projectPath(root, name, directory = false) {
  let file = root;
  const parts = name.split('/');
  for (const [i, part] of parts.entries()) {
    if (!part || part === '.' || part === '..' || /[\\:]/.test(part)) throw new Error(`Invalid project path: ${name}`);
    file = join(file, part);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && (directory || i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) {
      throw new Error(`Unexpected project file or link: ${name}`);
    }
  }
  return file;
}

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const jsonText = value => JSON.stringify(value, null, 2) + '\n';

export function replaceFile(file, data) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, data, { flag: 'wx' });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function object(value, label) {
  if (typeof value !== 'object' || !value || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value;
}

export function readProject(repoRoot, directory) {
  const projectDir = externalDirectory(repoRoot, directory);
  const source = name => {
    const path = projectPath(projectDir, name);
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  };
  const packageText = source('package.json');
  if (!packageText) throw new Error(`Missing package.json in ${projectDir}`);
  const pkg = object(JSON.parse(packageText), 'package.json');
  for (const key of ['gameKit', 'dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides', 'scripts']) {
    if (Object.hasOwn(pkg, key)) object(pkg[key], `package.json#${key}`);
  }
  const metaText = source('.game-kit.json');
  const meta = metaText === undefined ? {} : object(JSON.parse(metaText), '.game-kit.json');
  if (meta.linkedPackages !== undefined && !Array.isArray(meta.linkedPackages)) throw new Error('Invalid linkedPackages');
  return { projectDir, pkg, meta, packageText, metaText };
}

function serialize(original, next) {
  if (!original) return jsonText(next);
  const indent = original.match(/\n([ \t]+)"/)?.[1] ?? (original.includes('\n') ? 2 : 0);
  const json = JSON.stringify(next, null, indent) + (original.endsWith('\n') ? '\n' : '');
  return original.includes('\r\n') ? json.replaceAll('\n', '\r\n') : json;
}

// No installer or filesystem writes during planning. Back up the exact npm
// inputs (including absence), not node_modules, which can be rebuilt from them.
export function applyProject(project, { packageChanged, metaChanged, install }) {
  if (!packageChanged && !metaChanged && !install) return;
  const { projectDir, pkg, meta, packageText, metaText } = project;
  const originals = new Map([['package.json', packageText], ['.game-kit.json', metaText]]);
  for (const name of ['package-lock.json', 'npm-shrinkwrap.json']) {
    const file = projectPath(projectDir, name);
    originals.set(name, existsSync(file) ? readFileSync(file) : undefined);
  }
  const parent = projectPath(projectDir, '.local/sdk-backups', true);
  mkdirSync(parent, { recursive: true });
  const backup = mkdtempSync(join(parent, 'before-'));
  const absent = [];
  for (const [name, bytes] of originals) {
    if (bytes === undefined) absent.push(name);
    else writeFileSync(join(backup, name), bytes);
  }
  writeFileSync(join(backup, 'absent.json'), jsonText(absent));
  try {
    if (packageChanged) replaceFile(join(projectDir, 'package.json'), serialize(packageText, pkg));
    if (metaChanged) replaceFile(join(projectDir, '.game-kit.json'), serialize(metaText, meta));
    if (install) install(projectDir);
  } catch (error) {
    for (const [name, bytes] of originals) {
      const file = join(projectDir, name);
      if (bytes === undefined) rmSync(file, { force: true });
      else replaceFile(file, bytes);
    }
    throw new Error(`SDK update failed. Manifests restored; reinstall dependencies if needed. Backup: ${backup}`, { cause: error });
  }
  return backup;
}
