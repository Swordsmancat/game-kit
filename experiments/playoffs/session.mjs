import { randomInt } from 'node:crypto';

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const sides = ['a', 'b'];
const fresh = () => ({ history: [], inputs: [], seed: 0, end: null });
export const returnChoices = ['a', 'b', 'both', 'neither', 'unsure'];
export const answered = pair => Boolean(pair.vote) && (!('returnChoice' in pair) || returnChoices.includes(pair.returnChoice));

export function begin(briefs, slots, build, source, version) {
  const extra = randomInt(2) === 1;
  const first = shuffle([true, true, false, false, extra]);
  const pairs = shuffle([...briefs]).map(({ id }, index) => {
    const game = side => Object.keys(slots).find(key => slots[key].brief === id && slots[key].condition === side);
    const kit = first[index] ? 'a' : 'b';
    return { id, kit, entries: { [kit]: game('kit'), [kit === 'a' ? 'b' : 'a']: game('direct') },
      runs: { a: fresh(), b: fresh() }, vote: null, side: 'a',
      ...(version === 2 ? { returnChoice: null, reason: '' } : {}) };
  });
  return { build, version, source, pairs, index: 0, revision: 0, revealed: false };
}

function replay(rules, run) {
  let s = rules.start(run.seed);
  for (const move of run.inputs) s = rules.apply(s, move);
  return s;
}

const played = run => run.inputs.length > 0 || run.history.length > 0;

/** Only acknowledged moves count towards a ballot. Resuming a pair reconstructs both boards. */
export function accept(session, command, catalog) {
  if (command.revision !== session.revision || session.revealed) return false;
  const { pairs, index } = session;
  const pair = pairs[index];
  const run = pair.runs[pair.side];
  const { rules } = catalog[pair.entries[pair.side]];
  switch (command.type) {
    case 'play': {
      const s = replay(rules, run);
      if (rules.end(s) || !rules.moves(s).includes(command.move)) return false;
      run.end = rules.end(rules.apply(s, command.move));
      run.inputs.push(command.move);
      break;
    }
    case 'retry':
    case 'new': {
      if (!run.inputs.length) return false;
      run.history.push({ seed: run.seed, inputs: run.inputs, end: run.end, restart: command.type });
      run.end = null;
      if (command.type === 'new') {
        const previous = run.seed;
        const period = rules.openingPeriod;
        if (period) {
          // Keep zero for the first visit. Cycle through positive seeds without repeats.
          run.seed = previous % period + 1;
        } else {
          do { run.seed = randomInt(1, 0x100000000); } while (run.seed === previous);
        }
      }
      run.inputs = [];
      break;
    }
    case 'side':
      if (!sides.includes(command.side) || (command.side === 'b' && !played(pair.runs.a))) return false;
      pair.side = command.side;
      break;
    case 'visit':
      if (!Number.isInteger(command.index) || !pairs[command.index] || !pairs.slice(0, command.index).every(answered)) return false;
      session.index = command.index;
      break;
    case 'vote': {
      if (!['a', 'b', 'tie'].includes(command.vote) || !sides.every(side => played(pair.runs[side]))) return false;
      pair.vote = command.vote;
      if (session.version === 2) break;
      const next = pairs.findIndex(p => !answered(p));
      if (next >= 0) session.index = next;
      break;
    }
    case 'return': {
      if (session.version !== 2 || !pair.vote || !returnChoices.includes(command.choice)) return false;
      const reason = command.reason ?? '';
      if (typeof reason !== 'string' || reason.length > 160) return false;
      pair.returnChoice = command.choice;
      pair.reason = reason.trim();
      const next = pairs.findIndex(p => !answered(p));
      if (next >= 0) session.index = next;
      break;
    }
    case 'reveal':
      if (!pairs.every(answered)) return false;
      session.revealed = true;
      break;
    default: return false;
  }
  session.revision++;
  return true;
}

export function present(session, catalog, briefs) {
  const { pairs, revision, index, revealed } = session;
  const briefOf = pair => briefs.find(b => b.id === pair.id);
  const results = pairs.map(p => {
    const result = { name: briefOf(p).name, vote: p.vote, answered: answered(p),
      returnChoice: p.returnChoice, reason: p.reason };
    if (!revealed) return result;
    const stats = side => {
      const { history, inputs } = p.runs[side];
      return { actions: history.reduce((n, r) => n + r.inputs.length, inputs.length),
        games: history.length + Number(inputs.length > 0) };
    };
    return { ...result, kit: p.kit, a: stats('a'), b: stats('b') };
  });
  const common = { results, revision, index, revealed, version: session.version };
  if (revealed) return { ...common, build: session.build, source: session.source };
  const pair = pairs[index];
  const { name, palette } = briefOf(pair);
  const { rules, render } = catalog[pair.entries[pair.side]];
  const run = pair.runs[pair.side];
  const state = replay(rules, run);
  const end = rules.end(state);
  let best = end?.score ?? null;
  let bestChain = end?.chain ?? null;
  for (const attempt of run.history) {
    const { score, chain } = attempt.end ?? {};
    if (score != null && (best === null || score > best)) best = score;
    if (chain && (!bestChain || chain.value > bestChain.value)) bestChain = chain;
  }
  return { ...common, name, palette, side: pair.side, html: render(state), end, best, bestChain,
    inputs: run.inputs.length, played: { a: played(pair.runs.a), b: played(pair.runs.b) } };
}
