import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { projectPath, readProject } from './sdkProject.mjs';
import { randomUUID } from 'node:crypto';
import { checkContractViolations, checkId, recallIssue, recurringDecisions, recurringMethods, summarizeMemory } from './designMemory.mjs';

const root = resolve(import.meta.dirname, '..');
const local = resolve(process.env.GAME_KIT_MEMORY_DIR ?? join(root, '.local/design-memory'));

function load(path) {
  if (!existsSync(path)) return [];
  const entries = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(entries)) throw new Error(`Expected an array: ${path}`);
  return entries;
}

function memoryFiles(project, projectRoot) {
  const name = `${checkId(project)}.json`;
  if (!projectRoot) return { shared: join(root, 'docs/design-memory', name), personal: join(local, name) };
  return {
    shared: projectPath(projectRoot, `docs/design-memory/${name}`),
    personal: projectPath(projectRoot, `.local/design-memory/${name}`),
  };
}

export function readMemory(project, projectRoot) {
  const files = memoryFiles(project, projectRoot);
  return summarizeMemory(project, [...load(files.shared), ...load(files.personal)]);
}

function examplePath(projectRoot, file) {
  return projectRoot ? projectPath(projectRoot, file.replaceAll('\\', '/')) : file;
}

function add(project, input, projectRoot) {
  const { shared, personal: path } = memoryFiles(project, projectRoot);
  const data = JSON.parse(readFileSync(input === '-' ? 0 : input, 'utf8').replace(/^\uFEFF/, ''));
  const additions = Array.isArray(data) ? data : [data];
  mkdirSync(dirname(path), { recursive: true });
  const lock = `${path}.lock`;
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    const personal = load(path);
    personal.push(...additions);
    const result = summarizeMemory(project, [...load(shared), ...personal]);
    for (const row of additions) if (row.example) examplePath(projectRoot, row.example.file);
    writeFileSync(temp, `${JSON.stringify(personal, null, 2)}\n`, { flag: 'wx' });
    renameSync(temp, path);
    return result;
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
    unlinkSync(lock);
  }
}

function projectDirectory(directory, command, id) {
  if (directory === undefined) return;
  if (command === 'methods' || command === 'recurring') throw new Error('--project 只用于单项目命令');
  const { projectDir, pkg, meta } = readProject(root, directory);
  const game = pkg.gameKit?.id ?? meta.slug ?? basename(projectDir);
  if (game !== id || (meta.slug !== undefined && meta.slug !== id)) throw new Error('PROJECT_MISMATCH 游戏 ID 与项目不符');
  return projectDir;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    const { values, positionals: [command, ...args] } = parseArgs({
      options: { project: { type: 'string', multiple: true } }, allowPositionals: true,
    });
    if (values.project?.length > 1) throw new Error('--project 只能指定一次');
    const projectRoot = projectDirectory(values.project?.[0], command, args[0]);
    let result;
    if (command === 'show' && args.length === 1) result = readMemory(args[0], projectRoot);
    else if (command === 'contracts' && args.length === 1) {
      const memory = readMemory(args[0], projectRoot);
      result = { project: memory.project, contracts: memory.contracts };
    } else if (command === 'check-contracts' && args.length === 2) {
      const memory = readMemory(args[0], projectRoot);
      const subject = JSON.parse(readFileSync(args[1] === '-' ? 0 : args[1], 'utf8').replace(/^\uFEFF/, ''));
      result = checkContractViolations(memory, subject);
      if (!result.ok) process.exitCode = 1;
    } else if (command === 'add' && args.length === 2) result = add(args[0], args[1], projectRoot);
    else if (command === 'recall' && args.length >= 3 && args.length <= 5) {
      const [project, issueId, scope, camera, size] = args;
      const available = file => {
        const info = statSync(examplePath(projectRoot, file), { throwIfNoEntry: false });
        return info?.isFile() && info.size > 0;
      };
      result = recallIssue(readMemory(project, projectRoot), issueId, scope, { available, camera, size });
    } else if ((command === 'recurring' || command === 'methods') && args.length >= 2) {
      const memories = [...new Set(args)].map(project => readMemory(project));
      result = command === 'methods' ? { methods: recurringMethods(memories) } : { candidates: recurringDecisions(memories) };
    } else throw new Error('用法 show <项目>、contracts <项目>、check-contracts <项目> <报告|->、add <项目> <文件|->、recall <项目> <issueId> <scope> [机位] [尺寸] 均可加 --project <仓外目录>。跨项目用 methods 或 recurring <项目> <项目> ...');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
