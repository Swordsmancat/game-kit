import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { tasks, spec } from './tasks.mjs';

export const root = resolve(import.meta.dirname, '../..');
const journal = /^\.local\/game-kit-content\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$/;

// Keep file bytes, including line endings, for exact inverse patches and rollback checks.
export function snapshot(directory) {
  const files = new Map();
  function visit(prefix) {
    for (const entry of readdirSync(join(directory, prefix), { withFileTypes: true })) {
      const name = prefix + entry.name;
      if (entry.isFile() && journal.test(name)) continue;
      if (entry.isDirectory()) visit(name + '/');
      else if (entry.isFile()) files.set(name, readFileSync(join(directory, name)));
      else throw new Error(`Unsupported project entry (no links): ${name}`);
    }
  }
  visit('');
  return files;
}

export function fingerprint(files) {
  const hash = createHash('sha256');
  for (const name of [...files.keys()].sort()) {
    const bytes = files.get(name);
    hash.update(`${name}\0${bytes.length}\0`).update(bytes);
  }
  return hash.digest('hex');
}

export function materialize(directory, files, names = files.keys()) {
  for (const name of names) {
    const path = join(directory, name);
    if (!files.has(name)) rmSync(path);
    else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, files.get(name));
    }
  }
}

export function temporary(files, run) {
  const parent = join(root, '.local');
  mkdirSync(parent, { recursive: true });
  const directory = mkdtempSync(join(parent, 'bench-'));
  try {
    materialize(directory, files);
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}

// The pre-migration price trial used this exact subset of the old workspace.
function historicalOutpost() {
  const revision = '746a503059713dd1b41c0386001faa6815565ee2';
  const tree = `${revision}:games/p1-2d-outpost`;
  const git = (...args) => execFileSync('git', args, { cwd: root });
  const names = git('ls-tree', '-r', '--name-only', tree, '--', 'src', 'package.json', 'index.html',
    'tsconfig.json', 'tsconfig.core.json', 'vite.config.ts').toString().trim().split('\n');
  return new Map(names.map(name => [name, git('show', `${tree}/${name}`)]));
}

// Exclude workspace output only while making a starting fixture. Any new trial files count.
function shippedSource(source) {
  const dir = join(root, source);
  const files = new Map();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'test-results', 'playwright-report', '.local', '.vite'].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [name, bytes] of snapshot(path)) files.set(`${entry.name}/${name}`, bytes);
    } else if (entry.isFile()) files.set(entry.name, readFileSync(path));
    else throw new Error(`Unsupported fixture entry: ${path}`);
  }
  return files;
}

export function baseline(task, path, project) {
  const definition = tasks[task];
  const legacy = task === 'price' && (path === 'legacy' || (!path && project && !existsSync(join(project, definition.document))));
  if (path === 'legacy' && !legacy) throw new Error('Legacy fixture is only available for price');
  const files = legacy ? historicalOutpost() : path || task === 'blank'
    ? snapshot(path ?? join(root, definition.source)) : shippedSource(definition.source);
  const old = task === 'price' && !files.has(definition.document);
  if (old && (!project || JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')).gameKit?.id === definition.game)) {
    // A named external trial needs a stable adapter ID. Archived hand-edited directories lack it.
    const manifest = JSON.parse(files.get('package.json'));
    if (!manifest.gameKit) {
      manifest.gameKit = { id: definition.game };
      files.set('package.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
    }
  }
  if (definition.document && !old) {
    const { tables } = JSON.parse(files.get(definition.document));
    if (tables.items && (tables.items.find(row => row.id === 'relic-compass')?.cost !== 15 || tables.items.some(row => row.id === 'lunar-dial'))) {
      throw new Error('Expected unmodified Outpost starting prices and items');
    }
    if (tables.enemies && (tables.enemies.find(row => row.id === 'skiff')?.behavior !== 'rush' ||
        tables.spawns.some(row => row.id === 'reinforcement') || tables.feedback.find(row => row.id === 'hit')?.label !== '命中')) {
      throw new Error('Expected unmodified Beacon starting rules');
    }
  }
  return { files, old, id: fingerprint(files) };
}

export const edits = {
  price: { operation: 'update', target: 'items', where: { id: 'relic-compass' }, changes: { cost: 12 } },
  unlock: { operation: 'create', target: 'items', rows: [{
    id: 'lunar-dial', nameEn: 'Lunar Dial', nameZh: '月影盘', cost: 19, scoreBonus: 65,
    unlockMetaRuns: 1, requires: 'relic-compass', icon: 'sprites/outpost-hull.png', sfx: 'audio/trade-coin.aud',
  }] },
  enemy: { operation: 'update', target: 'enemies', where: { id: 'skiff' }, changes: { behavior: 'split', child: 'shard' } },
  level: { operation: 'create', target: 'spawns', rows: [{ id: 'reinforcement', turn: 1, lane: 0, distance: 5, enemy: 'shell' }] },
  ui: { operation: 'update', target: 'feedback', where: { id: 'hit' }, changes: { label: '直击', color: '#89fcf2' } },
};

export function legacyChange(name, bytes) {
  const text = bytes.toString();
  switch (name) {
    case 'src/core/contentCatalog.ts': return text.replace('cost: 15,', 'cost: 12,');
    case 'src/dev/adapter.ts': return text.replace('defaultValue: 15,', 'defaultValue: 12,')
      .replaceAll("['shop.relic-compass.cost'] ?? 15", "['shop.relic-compass.cost'] ?? 12");
    case 'src/main.ts': return text.replace('gold: 25, hull: 10, score: 40', 'gold: 28, hull: 10, score: 40');
  }
}

export function changedFiles(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].filter(name =>
    !before.has(name) || !after.has(name) || !before.get(name).equals(after.get(name))).sort();
}

export function scope(task, base, files) {
  const { allowed } = spec(task, base.old);
  const changed = changedFiles(base.files, files).filter(name => !base.old || !files.has(name) || !base.files.has(name) ||
    files.get(name).toString().replaceAll('\r\n', '\n') !== base.files.get(name).toString().replaceAll('\r\n', '\n'));
  const outside = changed.filter(name => !(allowed.includes(name) || (task === 'blank' && name.startsWith('src/'))));
  if (base.old) {
    for (const name of allowed) {
      if (!changed.includes(name)) continue;
      const text = files.get(name)?.toString().replaceAll('\r\n', '\n');
      const original = base.files.get(name).toString().replaceAll('\r\n', '\n');
      if (text !== original && text !== legacyChange(name, base.files.get(name)).replaceAll('\r\n', '\n')) outside.push(name);
    }
  } else if (task === 'blank') {
    if (!changed.some(name => name.startsWith('src/core/') && /\.[cm]?[jt]s$/.test(name) && files.get(name)?.length)) {
      return { changed, outside, ok: false, error: 'Expected rules under src/core/' };
    }
  } else {
    const path = tasks[task].document;
    const original = JSON.parse(base.files.get(path));
    const edit = edits[task];
    const rows = original.tables[edit.target];
    let candidate;
    try { candidate = JSON.parse(files.get(path)); } catch (error) {
      return { changed, outside, ok: false, error: error.message };
    }
    if (edit.operation === 'create') {
      // Insertion position is unconstrained. Preserve every original row and its relative order.
      const submitted = candidate?.tables?.[edit.target];
      for (const row of edit.rows) {
        const index = Array.isArray(submitted) ? submitted.findIndex(entry => entry?.id === row.id) : -1;
        rows.splice(index < 0 ? rows.length : index, 0, row);
      }
    } else Object.assign(rows.find(row => row.id === edit.where.id), edit.changes);
    if (!isDeepStrictEqual(original, candidate)) {
      if (isDeepStrictEqual(JSON.parse(base.files.get(path)), candidate)) {
        return { changed, outside, ok: false, error: 'Missing requested row change' };
      }
      outside.push(`${path} (expected only the requested row delta)`);
    }
  }
  return { changed, outside, ok: changed.length > 0 && !outside.length };
}
