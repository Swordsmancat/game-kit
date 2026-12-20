import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { experimentFor, observation, summarize, transitions } from './measure.mjs';
import { measureRecovery } from './recovery';

const registered = readFileSync('experiments/generation/protocol.json', 'utf8');
const protocol = JSON.parse(registered);
const digest = content => createHash('sha256').update(content).digest('hex');
const parent = 'test-results/generation';
mkdirSync(parent, { recursive: true });
const dir = mkdtempSync(join(parent, 'run-'));
const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters(), defaultArtifactDir: dir });
const artifacts = {};

function audit(id, split) {
  const experiment = experimentFor(protocol, id, split);
  const response = cli.dispatch({ command: 'audit', strict: true, experiment, searchBudget: protocol.searchBudget });
  const path = response.artifacts?.auditReport;
  if (!path) throw new Error(response.error?.message ?? 'Missing audit report');
  artifacts[`${split}/${id}`] = relative(dir, path).replaceAll('\\', '/');
  const report = JSON.parse(readFileSync(path, 'utf8'));
  if (report.requestId !== response.requestId || report.ok !== response.ok) throw new Error('Inconsistent CLI result');
  return observation(experiment, report);
}

// Diagnosis passed every gate, so the registered intervention leaves all designs intact.
// Re-evaluate once per seed set. Do not count a duplicate of the same design as an improvement.
const rounds = {};
for (const split of ['diagnosis', 'holdout']) {
  const rows = {};
  for (const { id } of protocol.briefs) {
    try {
      rows[id] = audit(id, split);
    } catch (error) {
      rows[id] = { error: error.message };
      console.error(`${split}/${id}: ${error.message}`);
    }
  }
  const summary = summarize(protocol, rows);
  rounds[split] = { summary, rows };
  if (summary.incomplete) process.exitCode = 1;
}
const advisory = {};
for (const { id } of protocol.briefs) {
  const row = rounds.holdout.rows[id];
  if (row.error || row.gaps.length) continue;
  const trial = experimentFor(protocol, id, 'holdout');
  const result = measureRecovery(cli.manager.getAdapter(trial.game), trial);
  if (result.wins !== Math.round(row.rates.heuristic * trial.seeds.length)) throw new Error(`Control win mismatch: ${id}`);
  advisory[id] = result;
}
const summary = {
  source: 'sim', protocolSha256: digest(registered), bundleSha256: digest(readFileSync(process.argv[1])),
  seeds: protocol.seeds, rounds, transitions: transitions(protocol, rounds.diagnosis.rows, rounds.holdout.rows), advisory,
};
const output = join(dir, 'summary.json').replaceAll('\\', '/');
writeFileSync(output, JSON.stringify({ ...summary, artifacts }, null, 2) + '\n');
console.log(JSON.stringify({ output, ...summary }));
