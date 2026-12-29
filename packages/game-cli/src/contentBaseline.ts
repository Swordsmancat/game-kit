import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isRecord } from '@game-kit/core';
import { SelectorDiagnostic, type ContentDocument } from '@game-kit/plugin-selector/pure';
import { digest } from './contentStore';

interface Project {
  root: string;
  project: string;
  game: string;
  source: string;
  entries: readonly string[];
}

// Only enumerate host-owned paths. A received snapshot must never select a file to read.
function sourceFiles({ root, source, entries }: Project) {
  const files: Record<string, string> = {};
  function collect(path: string) {
    if (path === source) return;
    const file = join(root, path);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory()) {
      for (const name of readdirSync(file)) collect(`${path}/${name}`);
    } else if (stat.isFile()) files[path] = hash('sha256', readFileSync(file));
    else throw new SelectorDiagnostic('FORBIDDEN', path, 'regular source file without links');
  }
  collect('src');
  for (const path of entries) {
    // Adapter declarations are literal project files. Check every parent before following it.
    const parts = path.split('/');
    let prefix = '';
    for (const [i, part] of parts.entries()) {
      if (!part || part === '.' || part === '..' || /[\\:*?\[\]\0]/u.test(part)) {
        throw new SelectorDiagnostic('FORBIDDEN', path, 'literal project-relative file');
      }
      prefix = prefix ? `${prefix}/${part}` : part;
      const stat = lstatSync(join(root, prefix), { throwIfNoEntry: false });
      if (!stat) continue;
      if (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()) {
        throw new SelectorDiagnostic('FORBIDDEN', path, 'regular file without links');
      }
    }
    collect(path);
  }
  return files;
}

export function captureContent(scope: Project, document: ContentDocument) {
  const { game, source, project } = scope;
  const files = sourceFiles(scope);
  return { game, source, project, files, document, checksum: digest(JSON.stringify([game, source, project, document, files])) };
}

function gitBaseline({ root, source, entries }: Project) {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const commit = git('rev-parse', '--verify', 'HEAD').trim();
    const previous = git('show', `${commit}:./${source.replaceAll('\\', '/')}`);
    const paths = ['--', 'src', ...entries];
    const tracked = git('diff', '--name-only', '--relative', '--no-ext-diff', '--no-renames', '-z', commit, ...paths);
    const added = git('ls-files', '--others', '--exclude-standard', '-z', ...paths);
    return { commit, previous, files: (tracked + added).split('\0').filter(file => file && file !== source).sort() };
  } catch {
    throw new SelectorDiagnostic('INVALID', 'previous', `Git HEAD containing ${source}, or --previous with the original JSON or a content snapshot`);
  }
}

export function contentBaseline(scope: Project, input: unknown) {
  if (isRecord(input) && input.ok === true && 'data' in input) input = input.data;
  if (isRecord(input) && 'tables' in input) {
    return { baseline: { kind: 'document' }, before: input as unknown as ContentDocument, files: [] };
  }
  const current = sourceFiles(scope);
  const checkSources = () => {
    if (!isDeepStrictEqual(current, sourceFiles(scope))) {
      throw new SelectorDiagnostic('STALE', 'sources', 'unchanged source files during verification');
    }
  };
  if (input === undefined) {
    const { previous, commit, files } = gitBaseline(scope);
    return { baseline: { kind: 'git', commit }, before: JSON.parse(previous) as ContentDocument, files, checkSources };
  }
  if (!isRecord(input) || !isRecord(input.files) || !isRecord(input.document) || input.project !== scope.project ||
      input.game !== scope.game || input.source !== scope.source ||
      input.checksum !== digest(JSON.stringify([input.game, input.source, input.project, input.document, input.files]))) {
    throw new SelectorDiagnostic('INVALID', 'previous', 'original content JSON or an intact snapshot of this project');
  }
  const prior = input.files;
  const paths = new Set([...Object.keys(prior), ...Object.keys(current)]);
  const files = [...paths].filter(file => current[file] !== prior[file]).sort();
  return { baseline: { kind: 'snapshot', checksum: input.checksum }, before: input.document as unknown as ContentDocument, files, checkSources };
}
