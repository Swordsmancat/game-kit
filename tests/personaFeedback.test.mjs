import { describe, expect, it } from 'vitest';
import { buildFeedback } from '../scripts/play-evidence/persona-feedback.mjs';

// Fictional inputs; no game, controller or participant records are required.
const novice = 'first-time-novice';
const expert = 'architect-optimizer';
const source = 'synthetic-persona';
const step = stepIndex => ({ kind: 'step', ref: `step:${stepIndex}`, stepIndex });
const cell = (rootCause, fact, score = 2, index = 1) => ({
  rootCause, fact, summary: `对${fact}的看法`, score, reach: 'verified', evidence: [step(index)],
});

function panel(rows) {
  const reviewsByPersona = {}, runs = [];
  for (const [personaId, domains] of Object.entries(rows)) {
    const sessionId = `run-${personaId}`;
    for (const entry of Object.values(domains)) {
      entry.evidence = entry.evidence.map(ref => ({ ...ref, sessionId }));
    }
    reviewsByPersona[personaId] = { personaId, evidenceSource: source, verdict: 'mixed', domains };
    runs.push({ personaId, sessionId, independent: true, stopReason: 'satisfied', decisions: [
      { stepIndex: 1, frame: 'a.png', target: '横渡', expectation: '到达对岸', observation: '留在原地', matchedExpectation: false, stage: 'opening' },
      { stepIndex: 3, frame: 'b.png', target: '横渡', expectation: '到达对岸', observation: '已到对岸', matchedExpectation: true, stage: 'choice' },
    ] });
  }
  return { valid: true, evidenceSource: source, reviewsByPersona, runs };
}

describe('Synthetic feedback triage', () => {
  it('merges blockers and risks by cause, keeps distinct domain citations and ignores duplicate votes', () => {
    const report = panel({
      [novice]: {
        'ux-feel': { ...cell('crossing', '选择后仍在原地', 1), evidence: [step(1), step(1)] },
        'systems-content': cell('crossing', '未抵达下一段'),
      },
      [expert]: { 'core-gameplay': cell('crossing', '同样未前进') },
    });
    const { tasks } = buildFeedback(report);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ category: 'interaction', priority: 'blocker', personaIds: [novice, expert],
      domains: ['ux-feel', 'systems-content', 'core-gameplay'] });
    expect(tasks[0].evidence).toHaveLength(3);
    expect(tasks[0].evidence[0]).toMatchObject({ stepIndex: 1, personaId: novice, target: '横渡',
      expectation: '到达对岸', observation: '留在原地', matchedExpectation: false });
    const later = buildFeedback(panel({ [expert]: { 'ux-feel': cell('crossing', '观察文字变了') } }));
    expect(later.tasks[0].id).toBe(tasks[0].id);
  });

  it('uses normalized facts without a cause, preserving numbers and excluding unrelated positive ratings', () => {
    const { tasks, protect } = buildFeedback(panel({
      [novice]: { 'ux-feel': cell(undefined, ' Route  １。'), 'systems-content': cell(undefined, 'route 1') },
      [expert]: { 'ux-feel': cell(undefined, 'route 2', 4, 3) },
    }));
    expect(tasks).toHaveLength(1);
    expect(tasks[0].domains).toHaveLength(2);
    expect(tasks[0].counterEvidence).toEqual([]);
    expect(protect[0].rootCause).toBe('route 2');
  });

  it('links a contrary view and protects the successful route instead of averaging it away', () => {
    const { tasks, protect } = buildFeedback(panel({
      [novice]: { 'ux-feel': cell('交接', '错过时机') },
      [expert]: { 'core-gameplay': cell('交接', '换手后通过', 4, 3) },
    }));
    expect(tasks[0].personaIds).toEqual([novice]);
    expect(tasks[0].counterEvidence).toMatchObject([{ personaId: expert, domain: 'core-gameplay', stepIndex: 3 }]);
    expect(tasks[0].counterexample).toContain('换手后通过');
    expect(protect[0].counterEvidence).toMatchObject([{ personaId: novice, stepIndex: 1 }]);
    expect(protect[0].id).not.toBe(tasks[0].id);
  });

  it.each(['misread', 'misclick', 'unknown'])('quarantines %s even with a second citation or a frame-only reference', kind => {
    const report = panel({
      [novice]: { 'ux-feel': { ...cell('路径', '判断存疑', 1), preference: '希望直接通过', evidence: [step(3), step(1)] },
        'art-visuals': { ...cell('标记', '误读标记', 4), reach: 'observed', evidence: [{ kind: 'frame', ref: 'a.png' }] } },
      [expert]: { 'ux-feel': cell('路径', '另一条真实引用') },
    });
    report.adjudications = [{ personaId: novice, stepIndex: 1, kind, reason: '原帧待核' },
      { personaId: expert, stepIndex: 1, kind: 'correct', reason: '观察吻合' }];
    const feedback = buildFeedback(report);
    expect(feedback.tasks).toMatchObject([{ priority: 'risk', personaIds: [expert], counterEvidence: [] }]);
    expect(feedback.protect).toEqual([]);
    expect(feedback.preferences).toEqual([]);
    expect(feedback.collection).toMatchObject([{ personaIds: [novice], domains: ['ux-feel', 'art-visuals'] }]);
    expect(feedback.collection[0].evidence[0]).toMatchObject({ stepIndex: 1, fact: '原帧待核', adjudication: kind });
  });

  it('does not infer depth, willingness, or economic failure from missing opportunities or a budget stop', () => {
    const report = panel({ [novice]: {
      'core-gameplay': { ...cell('路线深度', '仅看到起点'), reach: 'observed' },
      'balance-economy': { score: 'uncovered', reach: 'unreached', uncoveredReason: '未触达选择', evidence: [] },
      'audio-soundscape': { score: 'not-applicable', reach: 'unreached', evidence: [] },
    } });
    report.runs[0].stopReason = 'budget';
    report.reviewsByPersona[novice].verdict = 'not-recommended';
    report.priorities = [{ kind: 'blocker', summary: '无法证实的结论', personaIds: [novice] }];
    const feedback = buildFeedback(report);
    expect(feedback.tasks).toEqual([]);
    expect(feedback.gaps.map(g => g.domains)).toEqual([['core-gameplay'], ['balance-economy']]);
    expect(feedback.collection[0].evidence[0].fact).toContain('预算');
  });

  it('separates rule checks, failed inputs, successful actions with unclear meaning and preferences', () => {
    const report = panel({ [novice]: {
      'polish-value': cell('恢复', '操作后没有恢复', 1),
      'ux-feel': cell('解释', '已经成功但没看懂变化', 2, 3),
      'core-gameplay': cell('策略', '改变路线仍选同一动作', 2, 3),
      'balance-economy': { ...cell('资源', '本次选择改变后续机会', 2, 3),
        choice: 'fast', forkDigest: 'sealed', evidence: [step(3), { kind: 'metric', ref: 'fork' }] },
      'art-visuals': { ...cell('色彩', '画面为暖色'), reach: 'observed', preference: '偏爱冷色' },
    } });
    expect(buildFeedback(report).gaps[0].domains).toEqual(['balance-economy']);
    report.fork = { sha256: 'sealed', choices: ['fast', 'slow'] };
    const { tasks, preferences } = buildFeedback(report);
    expect(tasks.map(t => t.category).sort()).toEqual(['comprehension', 'core-gameplay', 'economy', 'fault']);
    expect(tasks[0].category).toBe('fault');
    expect(tasks.find(t => t.category === 'economy').acceptance).toContain('净收益');
    expect(preferences[0].title).toContain('偏爱冷色');
  });

  it('requires a matching review citation before quoting veto counterexamples and excludes invalid or human reports', () => {
    const report = panel({ [novice]: { 'ux-feel': cell('时机', '没有前进') } });
    const review = report.reviewsByPersona[novice];
    review.vetoTriggered = ['timing'];
    review.vetoChecks = { timing: { confirmed: true, counterexample: '已试过慢速输入',
      evidence: { ...step(1), sessionId: report.runs[0].sessionId } } };
    expect(buildFeedback(report).tasks[0].counterexample).toBe('已试过慢速输入');
    review.vetoChecks.timing.evidence.sessionId = 'another';
    expect(buildFeedback(report).tasks[0].counterexample).not.toContain('慢速');
    expect(buildFeedback({ ...report, valid: false }).tasks).toEqual([]);
    expect(buildFeedback({ ...report, evidenceSource: 'human-playtest' }).tasks).toEqual([]);
  });
});
