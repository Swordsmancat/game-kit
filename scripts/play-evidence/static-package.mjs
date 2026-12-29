import { createHash } from 'node:crypto';
import { createReadStream, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readJson } from './evidence.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const byPath = (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
const safe = path => typeof path === 'string' && !/[\\:\x00-\x1f]/.test(path) &&
  path.split('/').every(part => part && part !== '.' && part !== '..');

// Include dormant chunks, hidden files and notices. Never follow a symlink or junction.
export async function lockStaticDirectory(directory) {
  const root = realpathSync(directory);
  const files = [];
  async function walk(folder, prefix) {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const path = prefix + item.name;
      const file = join(folder, item.name);
      if (!safe(path) || (!item.isDirectory() && !item.isFile()) || realpathSync(file) !== file) {
        throw new Error(`成品目录不允许链接或特殊文件 ${path}`);
      }
      if (item.isDirectory()) await walk(file, path + '/');
      else {
        const hash = createHash('sha256');
        for await (const chunk of createReadStream(file)) hash.update(chunk);
        files.push({ path, sha256: hash.digest('hex') });
      }
    }
  }
  await walk(root, '');
  if (!files.length) throw new Error('成品目录为空');
  files.sort(byPath);
  return { files, sha256: digest(JSON.stringify(files)) };
}

// The manifest explains references. Only completed browser requests count as loaded.
export function viteDependencies(root, paths) {
  const file = '.vite/manifest.json';
  if (!paths.has(file)) return;
  const manifest = readJson(join(root, file));
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error('无效的 Vite manifest');
  function chunk(key) {
    const path = manifest[key]?.file;
    if (!Object.hasOwn(manifest, key) || !paths.has(path)) throw new Error('Vite manifest 引用缺失的产物');
    return path;
  }
  return Object.entries(manifest).map(([key, row]) => ({
    path: chunk(key), entry: row.isEntry === true, dynamicEntry: row.isDynamicEntry === true,
    imports: (row.imports ?? []).map(chunk), dynamicImports: (row.dynamicImports ?? []).map(chunk),
  })).sort(byPath);
}

function validate(run) {
  const { files, sha256 } = run.bundle ?? {};
  if (run.kind !== 'static' || run.status !== 'passed' || !run.route || !run.actions?.length ||
      !Array.isArray(files) || !files.length || files.some(({ path, sha256 }, i) => !safe(path) ||
        (i && path <= files[i - 1].path) || !/^[a-f0-9]{64}$/.test(sha256)) || sha256 !== digest(JSON.stringify(files))) {
    throw new Error('成品摘要无效或路线未通过');
  }
  const paths = new Set(files.map(file => file.path));
  if (!Array.isArray(run.loaded) || !run.loaded.includes(run.entry) || run.loaded.some((path, i) =>
    !paths.has(path) || (i && path <= run.loaded[i - 1]))) throw new Error('加载集合无效');
  const { result } = run;
  if (!result || typeof result !== 'object' || Array.isArray(result) || !Object.keys(result).length ||
      !isDeepStrictEqual(result, JSON.parse(JSON.stringify(result)))) throw new Error('路线需要非空 JSON 操作结果');
}

export function sealStaticDelivery(run) {
  validate(run);
  return { ...run, sha256: digest(JSON.stringify(run)) };
}

export function compareStaticDelivery(left, right) {
  for (const record of [left, right]) {
    if (!record) throw new Error('缺少成品验收记录');
    const { sha256, ...run } = record;
    validate(run);
    if (sha256 !== digest(JSON.stringify(run))) throw new Error('成品验收记录已变更');
  }
  const compare = (a, b) => isDeepStrictEqual(a, b) ? 'same' : 'changed';
  return {
    bundle: compare(left.bundle.sha256, right.bundle.sha256),
    loaded: compare(left.loaded, right.loaded),
    route: compare([left.route, left.entry, left.actions], [right.route, right.entry, right.actions]),
    result: compare(left.result, right.result),
  };
}
