import { isDeepStrictEqual } from 'node:util';
import { returnChoices } from './session.mjs';

function replayAttempts(run, rules, learning, key) {
  if (!Array.isArray(run?.history) || !Array.isArray(run.inputs)) return null;
  const result = { actions: 0, completed: 0, won: 0, abandoned: 0, unfinished: 0, retry: 0, new: 0, attempts: [] };
  let previous;
  for (const attempt of [...run.history, run]) {
    const { seed, inputs, restart } = attempt ?? {};
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Array.isArray(inputs) || inputs.length > 40) return null;
    if (attempt !== run && (!inputs.length || !['retry', 'new'].includes(restart))) return null;
    if (previous ? (previous.restart === 'retry' ? seed !== previous.seed : !seed || seed === previous.seed) : seed !== 0) return null;
    if (previous?.restart === 'new' && rules.openingPeriod && seed !== previous.seed % rules.openingPeriod + 1) return null;
    if (!inputs.length) continue;
    let state = rules.start(seed), firstChanged = null;
    const trace = learning ? [state] : null;
    const same = previous?.restart === 'retry';
    let choices = 0;
    for (const [i, move] of inputs.entries()) {
      const moves = rules.moves(state);
      if (!moves.includes(move) || rules.end(state)) return null;
      if (moves.length > 1) choices++;
      if (same && i < previous.inputs.length && move !== previous.inputs[i]) firstChanged ??= i + 1;
      state = rules.apply(state, move);
      trace?.push(state);
    }
    const end = rules.end(state);
    if (!isDeepStrictEqual(end, attempt.end)) return null;
    const outcome = end ? end.won ? 'won' : 'lost' : attempt === run ? 'unfinished' : 'abandoned';
    if (end) {
      result.completed++;
      if (end.won) result.won++;
    } else result[outcome]++;
    if (previous) result[previous.restart]++;
    result.actions += inputs.length;
    const evidence = learning?.describeAttempt(trace, inputs, end, learning.lessons[key], same ? result.attempts.at(-1) : undefined);
    const layout = learning && { repeatsOpening: seed === 0 || isDeepStrictEqual(trace[0], rules.start(0)) };
    result.attempts.push({ seed, ...layout, start: previous?.restart ?? 'first', inputCount: inputs.length, choices,
      distinctMoves: new Set(inputs).size, firstChanged, outcome, end, ...evidence });
    previous = attempt;
  }
  return previous ? result : null;
}

/** Only completed, version-matched, replayable local responses can contribute to preference counts. */
export function analyzeAnswer(session, { buildId, briefs, slots, catalog, learning }) {
  if (session?.source !== 'local-play') return { excluded: 'source' };
  if (session.build !== buildId || session.version !== 2) return { excluded: 'build' };
  if (session.revealed !== true) return { excluded: 'unlocked' };
  const expected = new Set(briefs.map(b => b.id));
  if (!Array.isArray(session.pairs) || session.pairs.length !== expected.size) return { excluded: 'incomplete' };
  const preference = { kit: 0, direct: 0, tie: 0 };
  const willingness = { kit: { yes: 0, no: 0, unsure: 0 }, direct: { yes: 0, no: 0, unsure: 0 } };
  const pairs = [];
  for (const pair of session.pairs) {
    if (!expected.delete(pair?.id) || !['a', 'b'].includes(pair.kit) || !['a', 'b', 'tie'].includes(pair.vote) ||
        !returnChoices.includes(pair.returnChoice) || typeof pair.reason !== 'string' || pair.reason.length > 160) {
      return { excluded: 'incomplete' };
    }
    const chosen = pair.vote === 'tie' ? 'tie' : pair.vote === pair.kit ? 'kit' : 'direct';
    preference[chosen]++;
    const row = { id: pair.id, chosen, reason: pair.reason };
    for (const side of ['a', 'b']) {
      const arm = pair.kit === side ? 'kit' : 'direct';
      const key = pair.entries?.[side];
      if (slots[key]?.brief !== pair.id || slots[key].condition !== arm) return { excluded: 'assignment' };
      const stats = replayAttempts(pair.runs?.[side], catalog[key].rules, learning, key);
      if (!stats) return { excluded: 'replay' };
      const answer = pair.returnChoice === 'unsure' ? 'unsure' : ['both', side].includes(pair.returnChoice) ? 'yes' : 'no';
      willingness[arm][answer]++;
      row[arm] = { side, willingness: answer, ...stats };
    }
    pairs.push(row);
  }
  return { denominator: pairs.length, preference, reachedTarget: preference.kit >= 4, willingness, pairs };
}
