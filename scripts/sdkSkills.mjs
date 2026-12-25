import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { digest, jsonText, projectPath, replaceFile } from './sdkProject.mjs';

function collect(root, path, hashes) {
  for (const item of readdirSync(join(root, path), { withFileTypes: true })) {
    if (item.name === '.local' || item.name === '__pycache__' || item.name.endsWith('.pyc')) continue;
    const name = `${path}/${item.name}`;
    if (item.isDirectory()) collect(root, name, hashes);
    else if (item.isFile()) hashes[name] = digest(readFileSync(join(root, name)));
    else throw new Error(`Unsupported skill entry: ${name}`);
  }
}

// Merge only files managed at the previous sync. Never replace an entire
// skill directory: it can contain local rules, examples and private notes.
export function syncSkillFiles(repoRoot, projectDir, names, dryRun, metadata) {
  const root = join(repoRoot, '.agents/skills');
  const destination = projectPath(projectDir, '.agents/skills', true);
  const marker = projectPath(destination, '.game-kit-skills.json');
  const previous = existsSync(marker) ? JSON.parse(readFileSync(marker, 'utf8')) : {};
  const prior = previous.hashes ?? {};
  const hashes = Object.create(null);
  for (const name of names) collect(root, name, hashes);
  const changes = [], conflicts = [];
  for (const name of new Set([...Object.keys(hashes), ...Object.keys(prior)])) {
    if (!names.includes(name.split('/')[0])) throw new Error(`Invalid managed skill path: ${name}`);
    const file = projectPath(destination, name);
    const actual = existsSync(file) ? digest(readFileSync(file)) : undefined;
    if (actual === hashes[name]) continue;
    if (actual !== prior[name]) conflicts.push(name);
    else changes.push({ path: name, action: !actual ? 'add' : hashes[name] ? 'update' : 'remove' });
  }
  const result = { skills: names, changes, conflicts, dryRun };
  if (dryRun) return result;
  if (conflicts.length) throw new Error(`Local skill edits; reconcile before syncing: ${conflicts.join(', ')}`);
  const { frameworkRoot, frameworkCommit } = metadata;
  if (!changes.length && previous.frameworkRoot === frameworkRoot && previous.frameworkCommit === frameworkCommit &&
      JSON.stringify(prior) === JSON.stringify(hashes)) return { ...result, syncedAt: previous.syncedAt };
  mkdirSync(destination, { recursive: true });
  for (const { path, action } of changes) {
    const file = join(destination, path);
    if (action === 'remove') unlinkSync(file);
    else {
      mkdirSync(dirname(file), { recursive: true });
      replaceFile(file, readFileSync(join(root, path)));
    }
  }
  const state = { syncedAt: new Date().toISOString(), frameworkRoot, frameworkCommit, skills: names, hashes };
  replaceFile(marker, jsonText(state));
  return { ...result, syncedAt: state.syncedAt, frameworkRoot, frameworkCommit };
}
