import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { tasks, spec } from './tasks.mjs';
import { baseline, materialize } from './projects.mjs';
import { grade, gradeTrial } from './grade.mjs';
import { compare } from './metrics.mjs';

const help = `node scripts/authoring-bench/index.mjs
  list
  prepare TASK --project NEW_DIR [--baseline DIR|legacy]
  grade TASK --project DIR [--baseline DIR|legacy] [--undo RECEIPT] [--out REPORT]
    [--model ID --arm before|after --pair ID --session UNIQUE --protocol ID --metrics FILE]
  reference TASK|all [--baseline DIR|legacy] [--out REPORT]
  compare TRIAL.json ... [--out REPORT]
  stress [--out NEWFILE]
  play [--out NEWFILE]
  paired prepare|checkpoint|grade TASK --project DIR
  judgment prepare|freeze|reveal (run judgment --help for arguments)
Tasks: ${Object.keys(tasks).join(', ')}`;

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const options = ['project', 'baseline', 'undo', 'model', 'arm', 'pair', 'session', 'protocol', 'metrics', 'out'];

function main() {
  if (!process.argv[2] || ['--help', '-h', 'help'].includes(process.argv[2])) return console.log(help);
  if (['stress', 'play', 'paired', 'judgment'].includes(process.argv[2])) {
    const entry = resolve(import.meta.dirname, process.argv[2], 'index.mjs');
    const child = spawnSync(process.execPath, [entry, ...process.argv.slice(3)], { stdio: 'inherit' });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
    return;
  }
  const { positionals: [action, ...args], values: flags } = parseArgs({
    allowPositionals: true, options: Object.fromEntries(options.map(key => [key, { type: 'string' }])),
  });
  const allowed = { list: [], prepare: ['project', 'baseline'], grade: options, reference: ['out', 'baseline'], compare: ['out'] };
  if (!Object.hasOwn(allowed, action) || Object.entries(flags).some(([key, value]) => !allowed[action].includes(key) || !value.trim())) {
    throw new Error(help);
  }
  if (action === 'list') {
    if (args.length) throw new Error(help);
    return console.log(JSON.stringify(Object.keys(tasks).map(name => spec(name)), null, 2));
  }
  const [task] = args;
  const all = action === 'reference' && task === 'all' && !flags.baseline;
  if (action === 'compare' ? !args.length : (args.length !== 1 || !(all || Object.hasOwn(tasks, task)))) throw new Error(help);
  const { out, project } = flags;
  if (['prepare', 'grade'].includes(action) && !project) throw new Error('Expected --project DIR');
  if (project && out && (resolve(out) + sep).startsWith(resolve(project) + sep)) throw new Error('Keep reports outside the trial');
  const previous = out && existsSync(out) ? json(out) : null;
  if (previous && action !== 'grade') throw new Error(`Report already exists: ${out}`);
  let result;
  if (action === 'compare') {
    result = compare(args.map(json));
  } else if (action === 'reference') {
    const cases = (all ? Object.keys(tasks) : [task]).map(name => {
      try {
        const base = baseline(name, flags.baseline);
        return { task: name, baseline: base.id, ...grade(name, base) };
      } catch (error) { return { task: name, ok: false, error: error.message }; }
    });
    result = { kind: 'reference', ok: cases.every(row => row.ok), cases };
    if (!result.ok) process.exitCode = 1;
  } else {
    const base = baseline(task, flags.baseline, action === 'grade' ? project : undefined);
    if (action === 'prepare') {
      mkdirSync(dirname(resolve(project)), { recursive: true });
      mkdirSync(project);
      materialize(project, base.files);
      result = { ...spec(task, base.old), baseline: base.id, project: resolve(project) };
    } else {
      result = gradeTrial(task, base, {
        ...flags, metrics: flags.metrics ? json(flags.metrics) : undefined, undo: flags.undo ? json(flags.undo) : undefined,
      }, previous);
      if (!result.attempts.at(-1).ok) process.exitCode = 1;
    }
  }
  const text = JSON.stringify(result, null, 2);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    if (previous) {
      const temporary = `${out}.${process.pid}.tmp`;
      writeFileSync(temporary, text + '\n', { flag: 'wx' });
      renameSync(temporary, out);
    } else writeFileSync(out, text + '\n', { flag: 'wx' });
  }
  console.log(text);
}

try { main(); }
catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
