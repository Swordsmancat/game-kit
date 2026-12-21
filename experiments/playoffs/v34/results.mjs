import { analyze as validate } from '../v33/results.mjs';
import { groupChoice } from '../v33/session.mjs';

// The next attempt on the same game may happen after visiting other tiles.
function followUps(attempts) {
  const bucket = () => ({ opportunities: 0, retry: 0, new: 0 });
  const after = { win: bucket(), loss: bucket(), unfinished: bucket() };
  for (const [i, attempt] of attempts.entries()) {
    const result = !attempt.end ? after.unfinished : attempt.end.won ? after.win : after.loss;
    result.opportunities++;
    const next = attempts[i + 1];
    if (next) result[next.start]++;
  }
  return after;
}

function decision(id, baseline) {
  if (id === null) return 'unanswered';
  if (id === 'none' || id === 'tie') return id;
  return id === baseline ? 'original' : 'variant';
}

export function analyze(session, buildId, context) {
  const report = validate(session, buildId, context);
  if (report.excluded) return report;
  for (const [i, group] of report.groups.entries()) {
    const row = session.groups[i];
    if (row.idea !== null && (!group.eligible || !groupChoice(row, row.idea))) return { excluded: 'idea' };
    const { baseline } = context.protocol.groups[i];
    delete group.paper;
    delete group.replacedPaper;
    Object.assign(group, { baseline, idea: row.idea,
      replayChoice: decision(row.pick, baseline), ideaChoice: decision(row.idea, baseline) });
    for (const game of group.games) game.after = followUps(game.attempts);
  }
  return report;
}
