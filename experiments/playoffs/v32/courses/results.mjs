import { isDeepStrictEqual } from 'node:util';

function analyzeLevel(level, stage, describeAttempt) {
  if (!Array.isArray(level?.history) || !Number.isSafeInteger(level.visits) || level.visits < 0 ||
      !Number.isSafeInteger(level.exits) || level.exits < 0 || level.exits > level.visits) return null;
  const attempts = [];
  const { rules, lesson } = stage;
  let previous;
  for (const run of [...level.history, level.run]) {
    if (!Array.isArray(run?.inputs) || run.inputs.length > 40) return null;
    if (!run.inputs.length) {
      if (run !== level.run || run.end !== null) return null;
      continue;
    }
    if (!level.visits) return null;
    const trace = [rules.start(0)];
    for (const move of run.inputs) {
      const state = trace.at(-1);
      if (rules.end(state) || !rules.moves(state).includes(move)) return null;
      trace.push(rules.apply(state, move));
    }
    const end = rules.end(trace.at(-1));
    if (!isDeepStrictEqual(run.end, end)) return null;
    const at = previous ? run.inputs.findIndex((m, j) => j < previous.inputs.length && m !== previous.inputs[j]) : -1;
    const status = end ? end.won ? 'won' : 'lost' : run === level.run ? 'unfinished' : 'restarted';
    previous = { status, end, firstChanged: at < 0 ? null : at + 1,
      ...describeAttempt(trace, run.inputs, end, lesson, previous) };
    attempts.push(previous);
  }
  const win = attempts.findIndex(a => a.status === 'won');
  return { title: stage.title, change: stage.change, visits: level.visits, exits: level.exits,
    started: !!attempts.length, firstOutcome: attempts[0]?.status ?? null, firstWin: win < 0 ? null : win + 1, attempts };
}

export function analyzeSession(session, { catalog, buildId, describeAttempt }) {
  if (session?.source !== 'local-play') return { excluded: 'source' };
  if (session.build !== buildId) return { excluded: 'build' };
  if (!Array.isArray(session.games) || session.games.length !== catalog.length) return { excluded: 'games' };
  const games = [];
  for (const [i, { id, stages }] of catalog.entries()) {
    const data = session.games[i];
    if (data?.id !== id || !Array.isArray(data.levels) || data.levels.length !== stages.length ||
        typeof data.comment !== 'string' || data.comment.length > 160) return { excluded: 'games' };
    const levels = [];
    for (const [k, stage] of stages.entries()) {
      const level = analyzeLevel(data.levels[k], stage, describeAttempt);
      if (!level || (k && level.visits && !levels[k - 1].firstWin)) return { excluded: 'replay' };
      levels.push(level);
    }
    const transitions = levels.slice(1).map((next, k) => ({ from: k + 1, to: k + 2,
      eligible: !!levels[k].firstWin, entered: next.visits > 0, continued: next.started }));
    games.push({ id, comment: data.comment, highestPlayed: levels.filter(l => l.started).length,
      cleared: levels.filter(l => l.firstWin).length, levels, transitions });
  }
  return games.some(g => g.highestPlayed) ? { games, current: session.current } : { excluded: 'noInput' };
}

export function continuation(results, catalog) {
  return catalog.map(({ id, stages }, game) => ({ id,
    transitions: stages.slice(1).map((_, k) => {
      let eligible = 0, entered = 0, continued = 0;
      for (const { games } of results) {
        const row = games[game].transitions[k];
        eligible += Number(row.eligible);
        entered += Number(row.entered);
        continued += Number(row.continued);
      }
      return { from: k + 1, to: k + 2, eligible, entered, continued, rate: eligible ? continued / eligible : null };
    }) }));
}
