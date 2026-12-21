import { isDeepStrictEqual } from 'node:util';
import { validStart, feedback, groupChoice } from './session.mjs';

export function analyze(session, buildId, { protocol, catalog, replay }) {
  if (session?.source !== 'local-play') return { excluded: 'source' };
  if (session.build !== buildId) return { excluded: 'build' };
  if (session.groups?.length !== protocol.groups.length) return { excluded: 'groups' };
  const groups = [];
  for (const [i, spec] of protocol.groups.entries()) {
    const row = session.groups[i];
    if (row?.id !== spec.id || !Array.isArray(row.order) || row.order.length !== spec.games.length ||
        !spec.games.every(g => row.order.includes(g.id))) return { excluded: 'assignment' };
    const games = [];
    for (const id of row.order) {
      const game = catalog.get(id), data = session.games?.[id];
      if (!Array.isArray(data?.runs) || !feedback(data.answer, data.comment) ||
          (!data.runs.length && (data.answer || data.comment))) return { excluded: 'feedback' };
      const attempts = [];
      let last;
      for (const run of data.runs) {
        const actual = replay(game.rules, run?.tape, game.turns);
        if (!actual?.stats.presses || !validStart(last, run.start, run.tape.seed) ||
            !isDeepStrictEqual(actual.stats, run.stats) || (last && last.status !== 'end' && last.status !== run.start) ||
            (actual.stats.end ? run.status !== 'end' : !['active', 'home', 'pause', 'retry', 'new'].includes(run.status))) {
          return { excluded: 'replay' };
        }
        attempts.push({ start: run.start, seed: run.tape.seed, status: run.status, ...actual.stats });
        last = run;
      }
      if (last && ['retry', 'new'].includes(last.status)) return { excluded: 'replay' };
      const count = key => attempts.filter(a => a.start === key).length;
      games.push({ id, name: game.name, answer: data.answer, comment: data.comment, played: attempts.length,
        retry: count('retry'), new: count('new'), wins: attempts.filter(a => a.end?.won).length,
        reward: game.reward, signature: game.signature, attempts });
    }
    const eligible = games.every(game => game.played);
    if (row.pick !== null && (!eligible || !groupChoice(row, row.pick))) return { excluded: 'choice' };
    groups.push({ id: spec.id, name: spec.name, eligible, pick: row.pick,
      paper: spec.paper, replacedPaper: spec.paper && row.order.includes(row.pick) ? row.pick !== spec.paper : null, games });
  }
  return groups.some(group => group.games.some(g => g.played)) ? { groups } : { excluded: 'noInput' };
}
