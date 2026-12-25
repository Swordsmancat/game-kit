import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { checkContractViolations, checkId, recurringDecisions, summarizeMemory } from './designMemory.mjs';

const root = resolve(import.meta.dirname, '..');
const local = resolve(process.env.GAME_KIT_MEMORY_DIR ?? join(root, '.local/design-memory'));

function load(path) {
  if (!existsSync(path)) return [];
  const entries = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(entries)) throw new Error(`Expected an array: ${path}`);
  return entries;
}

export function readMemory(project, projectRoot) {
  const name = `${checkId(project)}.json`;
  const shared = load(join(projectRoot ?? root, 'docs/design-memory', name));
  const personal = load(join(projectRoot ? join(projectRoot, '.local/design-memory') : local, name));
  return summarizeMemory(project, [...shared, ...personal]);
}

function add(project, input) {
  const name = `${checkId(project)}.json`;
  const path = join(local, name);
  const data = JSON.parse(readFileSync(input === '-' ? 0 : input, 'utf8').replace(/^\uFEFF/, ''));
  mkdirSync(local, { recursive: true });
  const lock = `${path}.lock`;
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    const personal = load(path);
    personal.push(...Array.isArray(data) ? data : [data]);
    const shared = load(join(root, 'docs/design-memory', name));
    const result = summarizeMemory(project, [...shared, ...personal]);
    writeFileSync(temp, `${JSON.stringify(personal, null, 2)}\n`, { flag: 'wx' });
    renameSync(temp, path);
    return result;
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
    unlinkSync(lock);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [command, ...args] = process.argv.slice(2);
  try {
    let result;
    if (command === 'show' && args.length === 1) result = readMemory(args[0]);
    else if (command === 'contracts' && args.length === 1) {
      const memory = readMemory(args[0]);
      result = { project: memory.project, contracts: memory.contracts };
    } else if (command === 'check-contracts' && args.length === 2) {
      const memory = readMemory(args[0]);
      const subject = JSON.parse(readFileSync(args[1] === '-' ? 0 : args[1], 'utf8').replace(/^\uFEFF/, ''));
      result = checkContractViolations(memory, subject);
      if (!result.ok) process.exitCode = 1;
    } else if (command === 'add' && args.length === 2) result = add(...args);
    else if (command === 'recurring' && args.length >= 2) {
      result = { candidates: recurringDecisions([...new Set(args)].map(project => readMemory(project))) };
    } else throw new Error('Use show <project>, contracts <project>, check-contracts <project> <report|->, add <project> <file|-> or recurring <project> <project> ...');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
