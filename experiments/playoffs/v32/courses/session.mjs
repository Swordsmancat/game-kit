function fresh() { return { inputs: [], end: null }; }

export function begin(catalog, build, source) {
  return { build, source, revision: 0, current: null, games: catalog.map(({ id, stages }) => ({
    id, comment: '', levels: stages.map(() => ({ visits: 0, exits: 0, history: [], run: fresh() })),
  })) };
}

export function cleared(level) {
  return level.run.end?.won || level.history.some(run => run.end?.won);
}

function find(session, catalog) {
  const { game, stage } = session.current;
  return { record: session.games[game].levels[stage], definition: catalog[game].stages[stage] };
}

function replay(rules, run) {
  return run.inputs.reduce((state, input) => rules.apply(state, input), rules.start(0));
}

/** Store a visit on entry, but create a measured attempt only after a legal action. */
export function accept(session, command, catalog) {
  if (session.revision !== command.revision) return false;
  const { type, game, stage } = command;
  if (type === 'enter') {
    if (!Number.isInteger(game) || !Number.isInteger(stage)) return false;
    const levels = session.games[game]?.levels;
    if (!levels?.[stage] || (stage && !cleared(levels[stage - 1]))) return false;
    if (session.current) {
      if (session.current.game !== game || stage !== session.current.stage + 1 || !find(session, catalog).record.run.end?.won) return false;
    }
    session.current = { game, stage };
    levels[stage].visits++;
  } else if (type === 'comment') {
    if (!Number.isInteger(game) || !session.games[game] || !session.games[game].levels.some(l => l.run.inputs.length || l.history.length) ||
        typeof command.text !== 'string' || command.text.length > 160) return false;
    session.games[game].comment = command.text.trim();
  } else {
    if (!session.current) return false;
    const { record, definition: { rules } } = find(session, catalog);
    const { run } = record;
    if (type === 'home') {
      record.exits++;
      session.current = null;
    } else if (type === 'retry') {
      if (!run.inputs.length) return false;
      record.history.push(run);
      record.run = fresh();
    } else if (type === 'play') {
      if (run.end) return false;
      const state = replay(rules, run);
      if (!rules.moves(state).includes(command.move)) return false;
      run.end = rules.end(rules.apply(state, command.move));
      run.inputs.push(command.move);
    } else return false;
  }
  session.revision++;
  return true;
}

export function present(session, catalog) {
  const { current, revision } = session;
  const games = catalog.map(({ name, id, palette, stages }, i) => {
    const { comment, levels } = session.games[i];
    return { name, id, palette, comment, levels: levels.map((l, k) => ({ title: stages[k].title,
      unlocked: !k || cleared(levels[k - 1]), cleared: cleared(l), inputs: l.run.inputs.length,
      started: Boolean(l.history.length || l.run.inputs.length), ended: !!l.run.end })) };
  });
  if (!current) return { current, revision, games };
  const { record, definition } = find(session, catalog);
  const { run, history } = record;
  const { rules, render, goal } = definition;
  return { current, revision, games, goal, html: render(replay(rules, run)), end: run.end,
    attempts: history.length + Number(run.inputs.length > 0), inputs: run.inputs.length };
}
