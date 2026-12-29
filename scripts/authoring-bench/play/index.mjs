import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { appendTrial, metrics, trialIdentity } from '../metrics.mjs';
import { grade, prepare } from './grade.mjs';
import { startingPoint, tasks } from './tasks.mjs';

const help = `node scripts/authoring-bench/play/index.mjs
  [reference occlusion|combat|all] [--out NEWFILE]
  prepare occlusion|combat --project NEW_DIR [--out NEWFILE]
  grade occlusion|combat --project DIR [--out REPORT]
    [--model ID --arm before|after --pair ID --session ID --protocol ID --metrics FILE]`;
const json = file => JSON.parse(readFileSync(file, 'utf8'));

function main() {
  if (['--help', 'help', '-h'].includes(process.argv[2])) return console.log(help);
  const gradeFlags = ['project', 'model', 'arm', 'pair', 'session', 'protocol', 'metrics', 'out'];
  const allowed = { prepare: ['project', 'out'], grade: gradeFlags, reference: ['out'] };
  const { positionals, values } = parseArgs({ allowPositionals: true,
    options: Object.fromEntries(gradeFlags.map(key => [key, { type: 'string' }])) });
  const [action, task] = positionals.length ? positionals : ['reference', 'all'];
  const { out, project } = values;
  if (positionals.length > 2 || !Object.hasOwn(allowed, action) ||
      !(Object.hasOwn(tasks, task) || (action === 'reference' && task === 'all')) ||
      Object.entries(values).some(([key, value]) => !allowed[action].includes(key) || !value.trim()) ||
      (action !== 'reference' && !project)) throw new Error(help);
  if (project && out) {
    const path = relative(resolve(project), resolve(out));
    if (!isAbsolute(path) && !path.startsWith('..' + sep) && path !== '..') throw new Error('Reports must be outside the project');
  }
  if (action === 'prepare' && existsSync(project)) throw new Error(`Project already exists: ${project}`);
  if (out && existsSync(out) && action !== 'grade') throw new Error(`Report already exists: ${out}`);
  const previous = out && existsSync(out) ? json(out) : null;
  if (out && existsSync(out) && !previous) throw new Error(`Invalid previous report: ${out}`);
  let result;
  if (action === 'reference') {
    const cases = (task === 'all' ? Object.keys(tasks) : [task]).map(name => {
      try {
        const base = startingPoint(name);
        return { task: name, baseline: base.id, ...grade(name, base) };
      } catch (error) { return { task: name, ok: false, error: error.message }; }
    });
    result = { kind: 'reference', ok: cases.every(row => row.ok), cases };
    if (!result.ok) process.exitCode = 1;
  } else {
    const base = startingPoint(task);
    if (action === 'prepare') result = prepare(task, base, project);
    else {
      const identity = trialIdentity(task, base.id, values);
      const measured = metrics(values.metrics ? json(values.metrics) : undefined);
      const attempt = grade(task, base, project);
      result = appendTrial(identity, previous, { ...attempt, metrics: measured });
      if (!attempt.ok) process.exitCode = 1;
    }
  }
  const text = JSON.stringify(result, null, 2);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    const destination = previous ? `${out}.${process.pid}.tmp` : out;
    writeFileSync(destination, text + '\n', { flag: 'wx' });
    if (previous) renameSync(destination, out);
  }
  console.log(text);
}

try { main(); }
catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
