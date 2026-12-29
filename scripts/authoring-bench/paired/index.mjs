import { readFileSync, writeFileSync } from 'node:fs';
import { appendTrial, compare, metrics, trialIdentity } from '../metrics.mjs';
import { resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { checkpoint, prepare, prompts, trial } from './trials.mjs';

const help = `node scripts/authoring-bench/paired/index.mjs
  prepare TASK --project NEW_DIR
  checkpoint prices|conflict --project DIR
  grade TASK --project DIR [--model MODEL --arm before|after --pair ROUND --session ID --protocol ID --metrics INPUT --out FILE [--retry PRIOR]]
  compare TRIAL.json ... [--out NEWFILE]
TASK: ${Object.keys(prompts).join(', ')}`;

async function run() {
  if (['help', '--help', '-h'].includes(process.argv[2])) return console.log(help);
  const keys = ['project', 'model', 'arm', 'pair', 'session', 'protocol', 'metrics', 'out', 'retry'];
  const { positionals, values } = parseArgs({ allowPositionals: true,
    options: Object.fromEntries(keys.map(key => [key, { type: 'string' }])) });
  const [action, task] = positionals;
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  if (Object.values(values).some(value => !value.trim())) throw new Error(help);
  function emit(result) {
    const text = JSON.stringify(result, null, 2);
    if (values.out) writeFileSync(values.out, text + '\n', { flag: 'wx' });
    console.log(text);
  }
  if (action === 'compare') {
    if (!task || Object.keys(values).some(key => key !== 'out')) throw new Error(help);
    const trials = positionals.slice(1).map(read);
    if (trials.some(row => !Object.hasOwn(prompts, row.task))) throw new Error('Expected paired tasks');
    return emit(compare(trials, { paired: Object.keys(prompts) }));
  }
  if (positionals.length !== 2 || !Object.hasOwn(prompts, task) || !values.project ||
      !['prepare', 'checkpoint', 'grade'].includes(action)) throw new Error(help);
  const project = resolve(values.project);
  const base = trial(task);
  if (action !== 'grade') {
    if (Object.keys(values).length !== 1) throw new Error(help);
    return emit(action === 'prepare' ? prepare(base, project) : checkpoint(base, project));
  }
  if (values.out && [project, project + '.paired'].some(dir => (resolve(values.out) + sep).startsWith(dir + sep))) {
    throw new Error('Keep reports outside the trial and checkpoint directories');
  }
  const identity = trialIdentity(task, base.id, values);
  if ((values.retry || values.metrics) && identity.kind !== 'trial') throw new Error(help);
  const prior = values.retry ? read(values.retry) : undefined;
  const cost = metrics(values.metrics ? read(values.metrics) : {});
  const result = await (await import('./grade.mjs')).grade(base, project);
  if (identity.kind === 'trial') {
    const { restore: rollback, ...graded } = result;
    emit(appendTrial(identity, prior, { ...graded, rollback, metrics: cost }));
  } else emit(result);
  if (!result.ok) process.exitCode = 1;
}

try { await run(); } catch (error) {
  console.log(JSON.stringify({ ok: false, diagnostics: [error.message] }));
  process.exitCode = 1;
}
