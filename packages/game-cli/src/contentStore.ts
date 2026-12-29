import { hash, randomUUID } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { SelectorDiagnostic, type ContentDocument, type ProjectContent } from '@game-kit/plugin-selector/pure';
import { checkContent } from '@game-kit/plugin-selector/generate';

export const digest = (text: string) => hash('sha256', text);

function conflict(path: string, expected: string): never {
  throw new SelectorDiagnostic('STALE', path, expected);
}

function sourceFile(root: string, source: string) {
  const parts = source.split(/[\\/]/);
  if (isAbsolute(source) || source.includes(':') || !source.endsWith('.json') || parts.some(p => !p || p === '.' || p === '..')) {
    throw new SelectorDiagnostic('FORBIDDEN', 'source', 'project-relative JSON file');
  }
  let file = root;
  for (const part of parts) {
    file = join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw new SelectorDiagnostic('FORBIDDEN', 'source', 'path without symlinks');
  }
  if (!lstatSync(file).isFile() || resolve(realpathSync(file)) !== resolve(file)) {
    throw new SelectorDiagnostic('FORBIDDEN', 'source', 'regular file inside this project');
  }
  return file;
}

function historyDirectory(root: string, create: boolean) {
  let dir = root;
  for (const segment of ['.local', 'game-kit-content']) {
    dir = join(dir, segment);
    if (create && !lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
    if (!lstatSync(dir).isDirectory() || resolve(realpathSync(dir)) !== resolve(dir)) {
      throw new SelectorDiagnostic('FORBIDDEN', 'history', 'project-local directory without symlinks');
    }
  }
  return dir;
}

/** Only the host chooses the project. Receipts contain no replacement data, paths or executable instructions. */
export function openContent(root: string, game: string, spec: ProjectContent) {
  const base = realpathSync(root);
  const file = sourceFile(base, spec.source);
  const original = readFileSync(file, 'utf8');
  const revision = digest(original);
  const project = digest(JSON.stringify([file, game, spec.source]));
  const document: ContentDocument = JSON.parse(original);

  function replace(next: string, save?: () => void) {
    const lock = file + '.lock';
    const temp = join(dirname(file), `.${randomUUID()}.tmp`);
    let fd;
    try {
      fd = openSync(lock, 'wx');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new SelectorDiagnostic('BUSY', 'source', 'unlocked project');
      throw error;
    }
    try {
      writeFileSync(temp, next, { flag: 'wx', mode: lstatSync(file).mode, flush: true });
      save?.();
      if (readFileSync(sourceFile(base, spec.source), 'utf8') !== original) conflict('source', 'unchanged file');
      renameSync(temp, file);
    } finally {
      closeSync(fd);
      rmSync(lock, { force: true });
      rmSync(temp, { force: true });
    }
  }

  function commit(next: string) {
    const undo = { transaction: randomUUID(), project, before: revision, after: digest(next) };
    replace(next, () => {
      const backup = join(historyDirectory(base, true), `${undo.transaction}.json`);
      writeFileSync(backup, JSON.stringify({ undo, original }), { flag: 'wx', mode: 0o600, flush: true });
    });
    return undo;
  }

  function undo(receipt: unknown) {
    if (!receipt || typeof receipt !== 'object' || !('transaction' in receipt) || typeof receipt.transaction !== 'string' ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(receipt.transaction) || !('project' in receipt) ||
        receipt.project !== project || !('after' in receipt) || receipt.after !== revision) conflict('undo', 'receipt for current project and revision');
    const backup = join(historyDirectory(base, false), `${receipt.transaction}.json`);
    if (!lstatSync(backup, { throwIfNoEntry: false })?.isFile()) conflict('undo', 'saved transaction');
    const saved = JSON.parse(readFileSync(backup, 'utf8'));
    if (!isDeepStrictEqual(saved.undo, receipt) || typeof saved.original !== 'string' || digest(saved.original) !== saved.undo.before) {
      conflict('undo', 'unchanged transaction and backup');
    }
    const { issues } = checkContent(spec, JSON.parse(saved.original));
    if (issues.length) conflict('undo', `compatible original content (${issues[0]!.expected})`);
    replace(saved.original);
    return saved.undo.before as string;
  }
  return { document, project, revision, commit, undo };
}
