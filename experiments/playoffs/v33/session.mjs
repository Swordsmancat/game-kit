import { randomInt } from 'node:crypto';

function shuffled(group) {
  const order = group.games.map(game => game.id);
  for (let i = order.length - 1; i; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { id: group.id, order, pick: null };
}
export function begin({ protocol, catalog }, build, source) {
  return { build, source, revision: 0, groups: protocol.groups.map(shuffled),
    games: Object.fromEntries([...catalog.keys()].map(id => [id, { runs: [], answer: null, comment: '' }])) };
}

export function groupChoice(group, value) {
  return group.order.includes(value) || ['none', 'tie'].includes(value);
}
export function feedback(answer, comment) {
  return [null, 'yes', 'no', 'unsure'].includes(answer) && typeof comment === 'string' && comment.length <= 160;
}
export function validStart(last, start, seed) {
  return last ? (start === 'retry' && seed === last.tape.seed) || (start === 'new' && seed === 1 - last.tape.seed)
    : start === 'first' && seed === 0;
}

export function accept(session, command, { catalog, replay, continues }) {
  if (command.build !== session.build || command.revision !== session.revision) return false;
  const { id, type } = command;
  if (type === 'pick') {
    const group = session.groups.find(g => g.id === id);
    if (!group || !groupChoice(group, command.value) || !group.order.every(key => session.games[key].runs.length)) return false;
    group.pick = command.value;
  } else {
    const game = catalog.get(id);
    if (!game) return false;
    const data = session.games[id];
    const last = data.runs.at(-1);
    if (type === 'note') {
      if (!last || !feedback(command.answer, command.comment)) return false;
      data.answer = command.answer;
      data.comment = command.comment.trim();
    } else if (type === 'save') {
      const { tape, start, index, status } = command;
      if (!['active', 'pause', 'home', 'end'].includes(status)) return false;
      const run = replay(game.rules, tape, game.turns);
      if (!run?.stats.presses || !!run.state.end !== (status === 'end')) return false;
      if (index === data.runs.length && validStart(last, start, tape.seed)) {
        if (last && last.status !== 'end') last.status = start;
        data.runs.push({ start, tape, status, stats: run.stats });
      } else if (last && index === data.runs.length - 1 && last.start === start && last.status !== 'end' && continues(last.tape, tape)) {
        Object.assign(last, { tape, status, stats: run.stats });
      } else return false;
    } else return false;
  }
  session.revision++;
  return true;
}

export function present(session, { protocol }) {
  const groups = session.groups.map((row, i) => {
    const { name, optional, paper, games } = protocol.groups[i];
    return { ...row, name, optional, paper: row.pick ? paper : undefined, games: row.order.map(id => {
      const { runs, answer, comment } = session.games[id];
      const last = runs.at(-1);
      return { ...games.find(game => game.id === id), count: runs.length, answer, comment,
        seed: last?.tape.seed ?? 0, pending: last && last.status !== 'end' ? { tape: last.tape, start: last.start } : null,
        latest: last?.stats };
    }) };
  });
  return { build: session.build, revision: session.revision, groups };
}
