import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { summarize, validateBallot } from '../experiments/ablation/results.mjs';

it('retains incomplete preferences without counting unavailable games as losses', () => {
  const rows = [{ brief: 'bell', group: 'A', code: 'x' }, { brief: 'bell', group: 'B', code: 'y' },
    { brief: 'bell', group: 'C', status: 'missing' }];
  const games = ['x', 'y'].map(code => ({ code, played: false, continue: null, fit: null, reason: '' }));
  const order = { id: 'rater', build: 'v1', source: 'local-play', groups: [{ brief: 'bell', games, pick: null }] };
  const partial = structuredClone(order);
  partial.groups[0].games[0].played = true;
  const all = structuredClone(partial);
  all.groups[0].games[1].played = true;
  const responses = [partial, ...['tie', 'none', 'x'].map(pick => ({ ...all, groups: [{ ...all.groups[0], pick }] }))];
  for (const vote of responses) validateBallot(order, vote);
  expect(summarize(rows, responses).briefs[0]).toMatchObject({ expected: 3, submitted: 2, ties: 1, none: 1,
    unanswered: 1, treatments: [{ preferred: 1 }, { preferred: 0, unplayed: 1 }, { preferred: null }] });
  expect(() => validateBallot(order, order)).toThrow(/played/);
  expect(() => validateBallot(order, { ...partial, source: 'e2e' })).toThrow(/ballot/);
  expect(() => validateBallot(order, { ...partial, build: 'v2' })).toThrow(/ballot/);
  partial.groups[0].pick = 'x';
  expect(() => validateBallot(order, partial)).toThrow(/preference/);
  partial.groups[0].games.reverse();
  expect(() => validateBallot(order, partial)).toThrow(/order/);
});

function temporaryStudy() {
  const folder = mkdtempSync(join(tmpdir(), 'study-'));
  const dir = join(folder, 'study');
  function command(name, ...args) {
    const proc = spawnSync(process.execPath, ['experiments/ablation/run.mjs', name, dir, ...args], {
      encoding: 'utf8', env: { ...process.env, GAME_KIT_MEMORY_DIR: join(folder, 'memory') },
    });
    if (proc.status !== 0) throw new Error(proc.stderr);
    return JSON.parse(proc.stdout);
  }
  return { folder, dir, command };
}

it('isolates materials, freezes one batch and reveals only locked matching ballots', () => {
  const { folder, dir, command } = temporaryStudy();
  try {
    const { batch } = command('prepare', 'test-model');
    const { rows } = command('status');
    expect(rows.every(row => row.status === 'missing')).toBe(true);
    for (const row of rows) {
      const files = readdirSync(join(dir, 'kits', row.id));
      if (row.group === 'A') expect(files).toEqual(['task.json']);
      expect(files.includes('feedback.json')).toBe('CF'.includes(row.group));
      expect(files.includes('SKILL.md')).toBe('EF'.includes(row.group));
      if (row.brief !== 'bell') continue;
      const target = join(dir, 'submissions', row.id);
      mkdirSync(target, { recursive: true });
      writeFileSync(join(target, 'run.json'), JSON.stringify({ batch, model: 'test-model', job: row.id, isolated: true,
        tokens: row.group === 'C' ? 1e9 : 1000, seconds: 10, revisions: 0, mechanic: 'release' }));
      writeFileSync(join(target, 'index.html'), `<button onclick="this.disabled=true">${row.id}</button>`);
      if (row.group === 'D') {
        writeFileSync(join(target, 'review.md'), 'test');
        writeFileSync(join(target, 'response.md'), 'test');
      }
    }
    expect(() => command('freeze')).toThrow(/Incomplete/);
    expect(command('freeze', '--incomplete')).toMatchObject({ submitted: 3, total: 12 });
    expect(command('status')).toMatchObject({ status: 'awaiting_human' });
    expect(() => command('reveal')).toThrow(/No locked/);
    const { id, folder: pack } = command('ballot');
    const file = join(pack, 'answers.json');
    const answer = JSON.parse(readFileSync(file, 'utf8'));
    const bell = answer.groups.find(g => g.brief === 'bell');
    expect(bell.games.every(g => !('group' in g))).toBe(true);
    for (const game of bell.games) game.played = true;
    bell.pick = 'none';
    writeFileSync(file, JSON.stringify(answer));
    const game = join(pack, `${bell.games[0].code}.html`);
    const original = readFileSync(game);
    writeFileSync(game, 'changed version');
    expect(() => command('lock', id)).toThrow(/Changed playable/);
    writeFileSync(game, original);
    expect(command('lock', id)).toEqual({ locked: id });
    expect(() => command('lock', id)).toThrow(/EEXIST/);
    expect(command('status').status).toBe('blinded');
    const results = command('reveal');
    expect(results.briefs.find(g => g.id === 'bell')).toMatchObject({ none: 1, expected: 6, submitted: 3,
      treatments: [{}, {}, { status: 'overBudget' }, { status: 'invalid' }, {}, { status: 'invalid' }] });
    expect(() => command('ballot')).toThrow(/revealed/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}, 15000);

const metrics = { novelty: '玩法创新性', play: '实际可玩性', presentation: '美术与表现力', polish: '整体完成度', continue: '继续开发价值' };
function blankRatings() {
  return { novelty: null, play: null, presentation: null, polish: null, continue: null };
}

function metricOrder() {
  const games = ['x', 'y'].map(code => ({ code, played: false, ratings: blankRatings(), reason: '' }));
  return { id: 'voter', source: 'local-play', build: 'v2', metrics,
    groups: [{ brief: 'rain', title: '暴雨之前', prompt: '回家', games, picks: blankRatings() }] };
}

it('rejects changed v2 keys, unsupported ratings and preferences before eligible play', () => {
  const order = metricOrder();
  const partial = structuredClone(order);
  partial.groups[0].games[0].played = true;
  validateBallot(order, partial);
  expect(() => validateBallot(order, order)).toThrow(/played/);
  for (const change of [
    vote => { vote.metrics.play = '其他'; },
    vote => { delete vote.metrics.polish; },
    vote => { vote.groups[0].title = '另一题'; },
    vote => { vote.groups[0].games.reverse(); },
    vote => { vote.groups[0].games[0].fit = null; },
    vote => { vote.groups[0].pick = 'x'; },
    vote => { delete vote.groups[0].games[0].ratings.play; },
    vote => { vote.groups[0].games[0].ratings.fit = null; },
    vote => { delete vote.groups[0].picks.novelty; },
    vote => { vote.groups[0].picks.extra = null; },
    vote => { vote.groups[0].games[0].ratings.continue = 'unsure'; },
    vote => { vote.groups[0].games[0].ratings.polish = 5; vote.groups[0].games[0].reason = '好看'; },
    vote => { vote.groups[0].games[1].reason = '没玩过'; },
    vote => { vote.groups[0].picks.presentation = 'none'; },
  ]) {
    const vote = structuredClone(partial);
    change(vote);
    expect(() => validateBallot(order, vote)).toThrow();
  }
  partial.groups[0].games[1].played = true;
  partial.groups[0].picks.play = 'unknown';
  expect(() => validateBallot(order, partial)).toThrow(/preference/);
  const single = structuredClone(order);
  single.groups[0].games.pop();
  partial.groups[0].games.pop();
  partial.groups[0].picks.play = 'tie';
  expect(() => validateBallot(single, partial)).toThrow(/preference/);
});

it('reveals v2 preferences by metric across shuffled ballots and separates unrated, unplayed and unavailable', () => {
  const order = metricOrder();
  const partial = structuredClone(order);
  partial.groups[0].games[0].played = true;
  validateBallot(order, partial);
  const reversed = metricOrder();
  reversed.groups[0].games.reverse();
  const vote = structuredClone(reversed);
  const group = vote.groups[0];
  for (const game of group.games) game.played = true;
  Object.assign(group.games[1].ratings, { novelty: 'yes', play: 'no', polish: 'unsure' });
  group.games[1].reason = '新鲜，但操作不顺手';
  Object.assign(group.picks, { novelty: 'x', play: 'y', presentation: 'tie', polish: 'none' });
  validateBallot(reversed, vote);
  const rows = [{ brief: 'rain', group: 'A', code: 'x' }, { brief: 'rain', group: 'B', code: 'y' },
    { brief: 'rain', group: 'C', status: 'overBudget' }];
  const report = summarize(rows, [partial, vote]);
  expect(report.metrics).toEqual(metrics);
  expect(report.briefs[0]).toMatchObject({ expected: 3, submitted: 2,
    preferences: { novelty: { ties: 0, none: 0, unanswered: 1 }, presentation: { ties: 1, unanswered: 1 },
      polish: { none: 1, unanswered: 1 }, continue: { unanswered: 2 } },
    treatments: [
      { played: 2, unplayed: 0, preferred: { novelty: 1, play: 0 },
        ratings: { novelty: { yes: 1, no: 0, unsure: 0, unrated: 1 }, play: { no: 1 }, polish: { unsure: 1 }, continue: { unrated: 2 } },
        feedback: [{ reason: '' }, { reason: group.games[1].reason }] },
      { played: 1, unplayed: 1, preferred: { novelty: 0, play: 1 }, ratings: { play: { unrated: 1 } } },
      { status: 'overBudget', played: 0, unplayed: 0, preferred: null, ratings: null, feedback: [] },
    ] });
});

it('enforces v2 evidence by treatment and locks a partial blind ballot with no available city games', () => {
  const { folder, dir, command } = temporaryStudy();
  try {
    const { batch } = command('prepare', 'test-model', '--v2');
    const study = JSON.parse(readFileSync(join(dir, 'study.json'), 'utf8'));
    const rain = study.jobs.filter(job => job.brief === 'rain');
    const target = group => join(dir, 'submissions', rain.find(job => job.group === group).id);
    const save = (group, name, value) => writeFileSync(join(target(group), name), typeof value === 'string' ? value : JSON.stringify(value));
    for (const { group, id } of rain) {
      mkdirSync(target(group), { recursive: true });
      save(group, 'run.json', { batch, job: id, model: 'test-model', isolated: true, tokens: 1000, seconds: 25,
        revisions: 0, mechanic: 'release' });
      save(group, 'index.html', `<button onclick="this.disabled=true">${id}</button>`);
      if ('AB'.includes(group)) continue;
      for (const n of [1, 2, 3]) save(group, `${n}.md`, `草案 ${n}`);
      save(group, 'selection.md', '比较三种方案\r\nSELECT=2\r\n');
      if (group !== 'C') save(group, 'retrieval.json', { principles: ['challenge-clarity', 'productive-failure'] });
    }
    save('C', '3.md', ' 草案 1\n');
    save('D', 'retrieval.json', { principles: ['direct-manipulation', 'self-set-goals'] });
    save('F', 'review.md', '审稿');
    const status = () => command('status').rows.filter(row => row.brief === 'rain');
    expect(status()).toMatchObject([{ status: 'submitted' }, { status: 'submitted' }, { error: expect.stringMatching(/distinct/) },
      { error: expect.stringMatching(/retrieval/) }, { error: expect.stringMatching(/lessons/) }, { error: expect.stringMatching(/response/) }]);
    save('C', '3.md', '草案 3');
    save('C', 'selection.md', 'SELECT=1\nSELECT=2');
    save('D', 'retrieval.json', { principles: ['productive-failure', 'challenge-clarity'] });
    const lessons = [1, 2, 3].map(card => ({ card, misread: `错估距离${card}`, signal: '闪烁', adjust: '提前起跳', transfer: '换坡度', remove: '提示' }));
    for (const group of ['E', 'F']) save(group, 'lessons.json', lessons);
    save('F', 'response.md', '修订后再检查');
    expect(status()).toMatchObject([{}, {}, { error: expect.stringMatching(/selection/) }, { status: 'submitted' },
      { status: 'submitted' }, { error: expect.stringMatching(/Strict deck failed/) }]);
    save('C', 'selection.md', 'SELECT=1');
    expect(command('freeze', '--incomplete')).toMatchObject({ submitted: 5, total: 12 });
    const { id, folder: pack } = command('ballot');
    const path = join(pack, 'answers.json');
    const answer = JSON.parse(readFileSync(path, 'utf8'));
    expect(answer.metrics).toEqual(metrics);
    const group = answer.groups.find(g => g.brief === 'rain');
    expect(group.title).toBe('暴雨之前');
    expect(group.picks).toEqual(blankRatings());
    expect(group).not.toHaveProperty('pick');
    expect(group.games[0]).toEqual({ code: expect.any(String), played: false, ratings: blankRatings(), reason: '' });
    group.games[0].played = true;
    writeFileSync(path, JSON.stringify(answer));
    expect(command('lock', id)).toEqual({ locked: id });
    const result = command('reveal');
    expect(result.briefs.find(b => b.id === 'city')).toMatchObject({ expected: 6, submitted: 0,
      preferences: { novelty: { unanswered: 1 } } });
    expect(result.briefs.find(b => b.id === 'rain').treatments[5]).toMatchObject({ status: 'invalid', preferred: null });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}, 15000);
