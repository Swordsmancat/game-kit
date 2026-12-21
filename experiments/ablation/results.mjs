import { isDeepStrictEqual } from 'node:util';

const ratings = [null, 'yes', 'no', 'unsure'];

function hasKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function validateBallot(expected, response) {
  const metrics = expected.metrics && Object.keys(expected.metrics);
  if (response?.source !== 'local-play' || response.id !== expected.id || response.build !== expected.build ||
      (metrics && (!hasKeys(response, Object.keys(expected)) || !isDeepStrictEqual(response.metrics, expected.metrics))) ||
      !Array.isArray(response.groups) || response.groups.length !== expected.groups.length) throw new Error('Invalid ballot');
  let played = false;
  for (const [i, group] of response.groups.entries()) {
    const order = expected.groups[i];
    const codes = order.games.map(g => g.code);
    if (group?.brief !== order.brief || group.prompt !== order.prompt || !Array.isArray(group.games) ||
        (metrics && (group.title !== order.title || !hasKeys(group, Object.keys(order)))) ||
        !isDeepStrictEqual(group.games.map(g => g?.code), codes)) throw new Error('Changed blind order');
    for (const [index, game] of group.games.entries()) {
      if (metrics && (!hasKeys(game, Object.keys(order.games[index])) || !hasKeys(game.ratings, metrics))) {
        throw new Error('Invalid play feedback');
      }
      const values = metrics ? Object.values(game.ratings) : [game.continue, game.fit];
      const rated = values.some(Boolean);
      if (typeof game.played !== 'boolean' || !values.every(value => ratings.includes(value)) ||
          typeof game.reason !== 'string' || (!game.played && (rated || game.reason)) ||
          (rated && !game.reason.trim())) throw new Error('Invalid play feedback');
      played ||= game.played;
    }
    if (metrics && !hasKeys(group.picks, metrics)) throw new Error('Invalid preference keys');
    const picks = metrics ? Object.values(group.picks) : [group.pick];
    if (picks.some(pick => pick !== null) && (codes.length < 2 || !group.games.every(g => g.played) ||
        !picks.every(pick => pick === null || pick === 'tie' || pick === 'none' || codes.includes(pick)))) {
      throw new Error('Ineligible preference');
    }
  }
  if (!played) throw new Error('No games played');
}

function metricFeedback(metrics, responses, code, feedback) {
  if (!code) return { preferred: null, ratings: null, feedback: [] };
  const preferred = {};
  const ratings = {};
  for (const key of metrics) {
    preferred[key] = 0;
    for (const group of responses) if (group.picks[key] === code) preferred[key]++;
    const counts = { yes: 0, no: 0, unsure: 0, unrated: 0 };
    for (const game of feedback) counts[game.ratings[key] ?? 'unrated']++;
    ratings[key] = counts;
  }
  return { preferred, ratings, feedback: feedback.map(({ ratings, reason }) => ({ ratings, reason })) };
}

function preferences(metrics, responses) {
  const result = {};
  for (const key of metrics) {
    const counts = { ties: 0, none: 0, unanswered: 0 };
    for (const group of responses) {
      const pick = group.picks[key];
      if (pick === 'tie') counts.ties++;
      else if (pick === 'none') counts.none++;
      else if (pick === null) counts.unanswered++;
    }
    result[key] = counts;
  }
  return result;
}

export function summarize(rows, ballots) {
  const metrics = ballots[0]?.metrics;
  const keys = metrics && Object.keys(metrics);
  const briefs = [];
  for (const id of new Set(rows.map(r => r.brief))) {
    const entries = rows.filter(r => r.brief === id);
    const responses = ballots.map(b => b.groups.find(g => g.brief === id));
    const treatments = entries.map(({ group, status, mechanic, usage, code, error }) => {
      const feedback = code ? responses.map(g => g.games.find(game => game.code === code)) : [];
      const played = feedback.filter(g => g.played);
      const record = { group, status, mechanic, usage, error, played: played.length, unplayed: feedback.length - played.length };
      if (keys) return { ...record, ...metricFeedback(keys, responses, code, played) };
      return { ...record, preferred: code ? responses.filter(g => g.pick === code).length : null,
        feedback: played.map(g => ({ continue: g.continue, fit: g.fit, reason: g.reason })) };
    });
    const brief = { id, expected: entries.length, submitted: entries.filter(e => e.code).length };
    if (keys) briefs.push({ ...brief, title: responses[0].title, preferences: preferences(keys, responses), treatments });
    else briefs.push({ ...brief, ties: responses.filter(g => g.pick === 'tie').length,
      none: responses.filter(g => g.pick === 'none').length,
      unanswered: responses.filter(g => g.pick === null).length, treatments });
  }
  return { source: 'self-reported', ballots: ballots.length, ...(metrics && { metrics }), briefs };
}
