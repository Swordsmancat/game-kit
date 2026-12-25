import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { runStudyCommand } from '../scripts/play-evidence/persona-study.mjs';

// Entirely synthetic fixtures. No participant records or actual play sessions.
const novice = 'first-time-novice';
const optimizer = 'architect-optimizer';
const conditions = { build: 'a', platform: 'desktop', scenario: 'new-save', model: 'agent-v1', prompt: 'blind-v2', seed: '17' };
const roster = [
  { personaId: novice, tier: 'baseline-control', originalWeight: 0.1, normalizedWeight: 0.2 },
  { personaId: optimizer, tier: 'core', originalWeight: 0.4, normalizedWeight: 0.8 },
];

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'persona-study-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const save = (name, value) => {
    const path = join(dir, name);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  const read = name => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  return { dir, save, read };
}

function experiment() {
  const { dir, save, read } = workspace();
  vi.useFakeTimers({ toFake: ['Date'] });
  onTestFinished(() => vi.useRealTimers());
  vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
  const panel = { formatVersion: 2, panelId: 'cozy', genreId: 'cozy-companion', conditions, roster };
  save('panel.json', { ...panel, panelSha256: createHash('sha256').update(JSON.stringify(panel)).digest('hex') });
  const predictions = [true, true, false, false, 'abstain', true, true].map((menu, index) => ({
    participantId: `p-abc0000${index}`, personaId: novice,
    persona: { menu, purchase: 'forge', preference: 'neither' },
    baseline: { menu: index === 1 ? 'abstain' : false, purchase: 'none', preference: 'panel' },
  }));
  const plan = { conditions, scope: 'new desktop players', heldOut: true, baselinePrompt: 'ordinary-v2',
    targets: [
      { id: 'menu', kind: 'discovery', criterion: 'Opened menu within 60s' },
      { id: 'purchase', kind: 'first-choice', criterion: 'First purchase within 3 minutes', choices: ['forge', 'star', 'none'] },
      { id: 'preference', kind: 'preference', criterion: 'Asked after trying both builds', alternateBuild: 'b' },
    ], predictions };
  const data = { conditions: { ...conditions }, evidenceSource: 'synthetic-fixture',
    observations: [true, false, true, false, true, 'unknown'].map((menu, index) => ({
      participantId: predictions[index].participantId, informedConsent: true, unprompted: true,
      consentedAt: '2026-02-02T00:00:00Z', observedAt: '2026-02-02T00:05:00.000Z',
      outcomes: { menu, purchase: index ? 'unknown' : 'star', preference: index ? 'unknown' : 'neither' },
    })) };
  const freeze = () => {
    const { digest } = runStudyCommand('freeze', [dir, save('plan.json', plan)]);
    vi.setSystemTime(new Date('2026-02-03T00:00:00Z'));
    return () => runStudyCommand('reveal', [dir, save('observations.json', data), '--digest', digest]);
  };
  return { plan, data, read, save, freeze };
}

describe('Pseudonymous behavioral predictions (synthetic fixture)', () => {
  it('keeps unobserved choices, abstentions and absent participants out of the matched denominator', () => {
    const { freeze, read } = experiment();
    const reveal = freeze();
    const report = reveal();
    expect(read('human-comparison.json')).toEqual(report);
    expect(report).toMatchObject({ calibrationStatus: 'uncalibrated', evidenceSource: 'synthetic-fixture',
      expected: 7, observed: 6, missing: ['p-abc00006'] });
    const [menu, purchase, preference] = report.targets;
    expect(menu.persona).toMatchObject({ hit: 1, miss: 1, correctNegative: 1, falsePositive: 1,
      falsePositiveRate: 0.5, missRate: 0.5, abstain: 1, unknown: 2, agreement: 0.5 });
    expect(menu.paired).toMatchObject({ n: 3, personaOnly: 1, baselineOnly: 0, lift: 1 / 3 });
    expect(purchase.byChoice.find(c => c.choice === 'forge').persona.falsePositive).toBe(1);
    expect(purchase.byChoice.find(c => c.choice === 'star').persona.miss).toBe(1);
    expect(preference.paired).toMatchObject({ n: 1, lift: 1 });
    expect(() => reveal()).toThrow(/EEXIST/);
  });

  it('cannot replace predictions after observing outcomes or substitute a different build', () => {
    const { freeze, read, save } = experiment();
    const reveal = freeze();
    expect(freeze).toThrow(/EEXIST/);
    const panel = read('panel.json');
    save('panel.json', { ...panel, conditions: { ...conditions, build: 'b' } });
    expect(reveal).toThrow(/changed after initialization/);
    save('panel.json', panel);
    const lock = read('predictions.lock.json');
    lock.plan.predictions[0].persona.menu = false;
    save('predictions.lock.json', lock);
    expect(reveal).toThrow(/digest mismatch/);
  });

  it('requires an ordinary forecast and protects participant identity and unique assignment', () => {
    const { freeze, plan } = experiment();
    const row = plan.predictions[0];
    delete row.baseline.menu;
    expect(freeze).toThrow(/answers/);
    row.baseline.menu = false;
    row.participantId = 'user@example.invalid';
    expect(freeze).toThrow(/random participantId/);
    row.participantId = plan.predictions[1].participantId;
    expect(freeze).toThrow(/Duplicate participantId/);
  });

  it('rejects invalid consent, chronology, prompting, extra personal fields, duplicate observations and condition drift', () => {
    const { freeze, data } = experiment();
    const reveal = freeze();
    const sample = data.observations[0];
    for (const change of [
      { informedConsent: 'yes' }, { unprompted: false }, { email: 'redacted' }, { participantId: 'p-bad00000' },
      { consentedAt: '2026-02-02T01:00:00Z' }, { observedAt: '2026-01-30T01:00:00Z', consentedAt: '2026-01-30T00:00:00Z' },
      { observedAt: '2026-02-04T00:00:00Z' }, { outcomes: { ...sample.outcomes, menu: 'abstain' } },
    ]) {
      data.observations[0] = { ...sample, ...change };
      expect(reveal).toThrow(/consent|observation|Participant|freeze|answer/i);
    }
    data.observations[0] = sample;
    data.observations.push(sample);
    expect(reveal).toThrow(/Duplicate participantId/);
    data.observations.pop();
    data.conditions.seed = '18';
    expect(reveal).toThrow(/conditions/);
  });
});

function trial(id, { seed = '17', build = 'a', phase = 'blind', round = 1, noviceScore = 1, optimizerScore = 5 } = {}) {
  const heatmap = {}, reviewsByPersona = {}, runs = [];
  for (const { personaId } of roster) {
    const sessionId = `${id}-${personaId}`;
    const scores = { 'ux-feel': personaId === novice ? noviceScore : optimizerScore, 'art-visuals': 4,
      'audio-soundscape': 'uncovered', 'theme-narrative': 'not-applicable', 'core-gameplay': 3,
      'systems-content': 3, 'polish-value': 3, 'balance-economy': 3 };
    heatmap[personaId] = scores;
    const domains = Object.fromEntries(Object.entries(scores).map(([domain, score]) => [domain,
      { score, reach: typeof score === 'number' ? 'operated' : 'unreached' }]));
    reviewsByPersona[personaId] = { personaId, sessionId, evidenceSource: 'synthetic-persona', verdict: 'mixed', domains };
    runs.push({ personaId, sessionId, phase, round, independent: true, trajectoryId: `trajectory-${sessionId}`,
      durationMs: 12000, actions: 2, stopReason: 'budget', stages: ['opening', 'choice'], decisions: [
        { stage: 'opening', target: 'menu', expectation: 'open', observation: build === 'a' ? 'opened' : 'remained closed', matchedExpectation: build === 'a' },
        { stage: 'choice', target: 'menu', expectation: 'open', matchedExpectation: null },
      ] });
  }
  return { panelId: id, genreId: 'cozy-companion', roster: structuredClone(roster), conditions: { ...conditions, build, seed },
    phase, round, evidenceSource: 'synthetic-persona', valid: true, calibrationStatus: 'calibrated',
    heatmap, reviewsByPersona, runs, priorities: [{ kind: 'risk', domain: 'ux-feel', personaIds: [novice], summary: 'Missed menu' }] };
}

describe('Independent panel reports (synthetic fixtures)', () => {
  it('preserves repeated sessions, rounds and stage-specific trajectories while separating exposure and protocol', () => {
    const { save } = workspace();
    const later = trial('later', { round: 2, noviceScore: 3 });
    later.panelId = 'first';
    const alternateStage = trial('different');
    alternateStage.runs[0].stages.push('return');
    const shared = trial('shared');
    shared.runs[0].independent = false;
    const output = runStudyCommand('repeat', [save('first', trial('first')), save('later', later),
      save('guided', trial('guided', { phase: 'guided' })), save('other', alternateStage), save('shared', shared)]);
    expect(output.excluded).toMatchObject([{ panelId: 'shared' }]);
    expect(output.groups).toHaveLength(3);
    const group = output.groups[0];
    expect(group.rounds).toEqual([1, 2]);
    expect(group.personas.find(p => p.personaId === novice).domains['ux-feel']).toMatchObject({ bars: [1, 0, 1, 0, 0], spread: 2 });
    const ux = group.domains.find(d => d.domain === 'ux-feel');
    expect(ux.divergence.map(d => d.spread)).toEqual([4, 2]);
    expect(ux.sensitivity).toMatchObject({ equal: 3.5, weighted: 4.4, flips: true });
    expect(group.domains.find(d => d.domain === 'audio-soundscape')).toMatchObject({ n: 0, mean: null, uncovered: 4 });
    expect(output.calibrationStatus).toBe('uncalibrated');
  });

  it('joins shuffled reports by seed and preserves measured outcomes, contrary ratings, risks and retained strengths', () => {
    const { save } = workspace();
    const after = trial('b17', { build: 'b', noviceScore: 3, optimizerScore: 4 });
    after.roster.reverse();
    after.runs[0].durationMs = 9000;
    after.runs[0].stopReason = 'satisfied';
    const output = runStudyCommand('compare', ['--before', save('a17', trial('a17')),
      '--before', save('a12', trial('a12', { seed: '12' })), '--after', save('b12', trial('b12', { seed: '12', build: 'b' })),
      '--after', save('b17', after)]);
    expect(output.excluded).toEqual([]);
    expect(output.pairs.map(p => [p.beforePanelId, p.afterPanelId])).toEqual([['a17', 'b17'], ['a12', 'b12']]);
    const pair = output.pairs[0];
    expect(pair.changes.find(c => c.personaId === novice)).toMatchObject({ durationDeltaMs: -3000, stopChanged: true,
      deltas: { 'ux-feel': 2, 'audio-soundscape': null }, expectations: [{ stage: 'opening', delta: -1 }, { stage: 'choice', delta: null }] });
    const combined = output.groups[0].domains.find(d => d.domain === 'ux-feel');
    expect(combined.personas.find(p => p.personaId === novice)).toMatchObject({ improved: 1, unchanged: 1, meanDelta: 1 });
    expect(pair.domains.find(d => d.domain === 'ux-feel').sensitivity).toMatchObject({ equal: 0.5, weighted: -0.4, flips: true });
    expect(pair.regressions).toMatchObject([{ personaId: optimizer, domain: 'ux-feel', from: 5, to: 4 }]);
    expect(pair.retainedStrengths).toContainEqual(expect.objectContaining({ personaId: novice, domain: 'art-visuals' }));
    expect(pair.priorities).toEqual(after.priorities);
  });

  it('excludes conflicting evidence instead of reporting an apparent version improvement', () => {
    const { save } = workspace();
    const before = save('before', trial('a'));
    for (const [reason, mutate] of [
      ['prompt', b => { b.conditions.prompt = 'revealed'; }],
      ['unknown', b => { b.conditions.seed = 'unknown'; }],
      ['seed', b => { b.conditions.seed = 'missing'; }],
      ['coverage', b => { b.reviewsByPersona[novice].domains['ux-feel'].reach = 'observed'; }],
      ['coverage', b => { b.heatmap[novice]['ux-feel'] = b.reviewsByPersona[novice].domains['ux-feel'].score = 'uncovered'; }],
      ['roster', b => { b.roster[0].tier = 'core'; }],
      ['source', b => { b.evidenceSource = 'mixed'; }],
      ['trajectoryId', b => { b.runs[1].trajectoryId = `trajectory-a-${optimizer}`; }],
      ['sessionId', b => { b.runs[0].sessionId = b.reviewsByPersona[novice].sessionId = `a-${novice}`; }],
      ['coverage', b => { b.runs[0].budget = 10; }],
      ['coverage', b => { b.runs[0].profileDigest = 'different'; }],
      ['coverage', b => { b.runs[0].controllerDigest = 'different'; }],
      ['coverage', b => { b.runs[1].guideDigest = 'different'; }],
      ['incomplete', b => { b.runs[0].captureError = 'last observation missing'; }],
    ]) {
      const after = trial('b', { build: 'b' });
      mutate(after);
      const output = runStudyCommand('compare', ['--before', before, '--after', save('after', after)]);
      expect(output).toMatchObject({ comparable: false, pairs: [] });
      expect(output.excluded.flatMap(e => e.reasons).join(' ')).toContain(reason);
    }
  });

  it('does not pick a favorable pair from multiple matching seeds', () => {
    const { save } = workspace();
    const output = runStudyCommand('compare', ['--before', save('a', trial('a')),
      '--after', save('b', trial('b', { build: 'b' })), '--after', save('c', trial('c', { build: 'b', noviceScore: 5 }))]);
    expect(output.pairs).toEqual([]);
    expect(output.excluded.map(e => e.reasons)).toEqual(Array(3).fill(['ambiguous seed pair']));
  });
});
