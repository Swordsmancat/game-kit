import { isDeepStrictEqual } from 'node:util';

export function seedSet({ start, stride, count }) {
  return Array.from({ length: count }, (_, index) => start + stride * index);
}

export function experimentFor(protocol, id, split) {
  return {
    game: `${id}-v1`, base: {},
    policies: protocol.policies, metrics: [protocol.metric],
    maxStepsPerRun: protocol.maxStepsPerRun, seeds: seedSet(protocol.seeds[split]),
  };
}

/** A strict audit rejection is an observation. Missing evidence is a measurement error. */
export function observation(experiment, report) {
  const { gates, simulation, gateStatuses, strict } = report;
  const { game, seeds, policies, metrics, maxStepsPerRun, base } = experiment;
  if (report.source !== 'sim' || report.game !== game || !strict || !gates ||
      simulation.metric !== metrics[0] || simulation.maxStepsPerRun !== maxStepsPerRun ||
      !isDeepStrictEqual(simulation.seeds, seeds) || !isDeepStrictEqual(simulation.policies, policies) ||
      !isDeepStrictEqual(simulation.base, base)) throw new Error(`Evidence mismatch: ${game}`);
  const { challenge, agency, dominantOption, synergy, expertPlay, tension } = gates;
  const gaps = [];
  if (challenge?.unfinishedRuns !== 0 || agency.unfinishedRuns !== 0) gaps.push('unfinished');
  if (gates.skillGap?.pairedCount !== seeds.length || !expertPlay.comparisons.length ||
      expertPlay.comparisons.some(c => c.pairedRuns !== seeds.length)) gaps.push('unpaired');
  if (gates.invalidStateCount) gaps.push('invalid');
  if (report.ok !== (strict.failingGates.length === 0)) throw new Error(`Strict result mismatch: ${game}`);
  return {
    game, base, gates: gateStatuses, gaps, strict: report.ok && !gaps.length,
    classification: challenge?.classification, rates: challenge?.winRates,
    effect: agency.effect, choicePolicy: dominantOption.policy, choices: dominantOption.families,
    synergy: synergy?.triggeredRatio, closeCalls: tension.closeCallRatio,
    pairs: Object.fromEntries(expertPlay.comparisons.map(c => [c.policy, c.pairedRuns])),
  };
}

const warning = status => status === 'warn' || status === 'fail';

export function summarize(protocol, rows) {
  const gates = [...protocol.structuralGates, ...protocol.otherGates];
  const counts = Object.fromEntries(gates.map(g => [g, { warn: 0, fail: 0, uncovered: 0 }]));
  const summary = { n: protocol.briefs.length, structuralWarnings: 0, incomplete: 0, strictFailures: 0,
    errors: 0, trivial: 0, hopeless: 0, counts };
  for (const { id } of protocol.briefs) {
    const row = rows[id];
    if (!row || row.error) {
      summary.errors++;
      summary.incomplete++;
      summary.strictFailures++;
      continue;
    }
    let incomplete = row.gaps.length > 0;
    for (const g of gates) {
      const status = row.gates[g] ?? 'uncovered';
      if (status === 'pass') continue;
      if (status === 'uncovered') incomplete = true;
      counts[g][status]++;
    }
    if (incomplete) summary.incomplete++;
    if (incomplete || !row.strict) summary.strictFailures++;
    if (protocol.structuralGates.some(g => warning(row.gates[g]))) summary.structuralWarnings++;
    if (row.classification === 'hopeless') summary.hopeless++;
    if (row.classification === 'trivial') summary.trivial++;
  }
  return summary;
}

export function transitions(protocol, diagnosis, holdout) {
  return Object.fromEntries(protocol.briefs.map(({ id }) => {
    const a = diagnosis[id], b = holdout[id];
    if (a.error || b.error || a.gaps.length || b.gaps.length) return [id, { incomplete: true }];
    const changed = {};
    for (const gate of [...protocol.structuralGates, ...protocol.otherGates]) {
      const before = a.gates[gate] ?? 'uncovered', after = b.gates[gate] ?? 'uncovered';
      if (before !== after) changed[gate] = [before, after];
    }
    return [id, changed];
  }));
}
