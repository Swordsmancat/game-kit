import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { discoverWorkspaceAliases } from '../../scripts/workspaceAliases.mjs';
import { observation, seedSet } from '../generation/measure.mjs';
import { briefs, buildId, bytes, catalog, protocol, read, root, slots } from './catalog.mjs';
import { bundle } from './modules.mjs';
import { compareOpenings, learningSource } from './v32/learning.mjs';
import { verifyEntry, verifyBallot } from './verify.mjs';

const kit = Object.keys(slots).filter(key => slots[key].condition === 'kit');
const source = kit.map((key, i) => `import * as a${i} from './entries/${key}/src/core/analysis';`).join('\n');
const v32 = protocol.edition === 'v32';
const audit = await bundle(`${source}
  ${v32 ? learningSource(kit) : ''}
  export const tools = {${kit.map((key, i) => `'${key}':a${i}`).join(',')}};
  export { adapt } from './adapter';
  export { measureExperience, experienceNotes } from './experience';
  export { createSessionManager } from '@game-kit/plugin-dev-console/pure';
  export { runAuditCommand } from '@game-kit/game-cli/audit';`, discoverWorkspaceAliases(resolve(root, '../..')));
const { adapt, tools, createSessionManager, runAuditCommand, measureExperience, experienceNotes } = audit.api;
const manager = createSessionManager();
const config = JSON.parse(read('../generation/protocol.json'));
const split = process.argv.includes('--holdout') ? 'holdout' : 'diagnosis';
const seeds = seedSet(config.seeds[split]);
const output = resolve(root, '../../test-results/playoffs/audit');
mkdirSync(output, { recursive: true });
const dir = mkdtempSync(join(output, 'run-'));
const digest = value => createHash('sha256').update(value).digest('hex');
const summary = { source: 'sim', build: buildId, protocol: digest(read('protocol.json')), playable: digest(bytes),
  instrumentation: digest(audit.bytes), split, seeds, rows: {}, experience: { ...experienceNotes, rows: {} } };
const save = (name, value) => writeFileSync(join(dir, name + '.json'), JSON.stringify(value, null, 2) + '\n');
if (v32) summary.learning = { ...audit.api.evidence,
  layouts: 'opening 是固定首局。variants 保留全量配对，repeatsOpening 列出与首局相同的种子，newLayouts 按不同的非首局初始状态各列一次。留出种子与诊断种子可能对应相同布局。',
  rows: {} };

// Both arms get identical input / replay checks. Only framework designs get gameplay diagnostics.
for (const [key, { brief }] of Object.entries(slots)) {
  const examples = verifyEntry(key, catalog[key], tools[key]);
  if (tools[key]) manager.registerAdapter(adapt(briefs.find(b => b.id === brief), catalog[key].rules, tools[key], examples));
  if (v32 && tools[key]) {
    const lesson = audit.api.lessons[key];
    const rules = catalog[key].rules;
    summary.learning.rows[brief] = compareOpenings(rules, lesson, seeds, audit.api.measure);
  }
}
verifyBallot(briefs, slots, catalog, protocol.version);
console.log('Replay, controls, resampling, terminal states and blind ballot verified.');
for (const { id } of briefs) {
  const experiment = { game: id, base: {}, policies: config.policies, metrics: [config.metric], seeds, maxStepsPerRun: 40 };
  const result = runAuditCommand(manager, { experiment, strict: true, searchBudget: config.searchBudget }, `playoffs-${id}`);
  if (!result.data?.gateStatuses) throw Error(`${id}: ${result.error?.message ?? 'missing diagnostics'}`);
  const report = { source: 'sim', ok: result.ok, ...result.data };
  save(id, report);
  const row = observation(experiment, report);
  summary.rows[id] = row;
  const experience = measureExperience(manager.getAdapter(id), report.simulation);
  for (const policy of experiment.policies) {
    assert.equal(experience.policies[policy].winRate, row.rates[policy] ?? null, `${id}: inconsistent ${policy} replay`);
  }
  summary.experience.rows[id] = experience;
  console.log(id, row.strict ? 'pass' : report.strict.failingGates, row.rates, row.gaps);
  if (row.gaps.length) process.exitCode = 1;
}
assert.equal(Object.keys(summary.rows).length, kit.length);
save('summary', summary);
console.log(buildId, dir);
