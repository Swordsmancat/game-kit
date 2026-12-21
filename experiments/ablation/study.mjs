import { createHash, randomInt, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fingerprint } from './prepare.mjs';

function requireText(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${label}`);
}

const cards = ['1.md', '2.md', '3.md'];

function checkExploration(input, output, group, brief) {
  const drafts = cards.map(file => {
    const text = readFileSync(join(output, file), 'utf8');
    requireText(text, file);
    return text.trim().replaceAll('\r\n', '\n');
  });
  if (new Set(drafts).size !== cards.length) throw new Error('Expected three distinct drafts');
  const selections = readFileSync(join(output, 'selection.md'), 'utf8').split(/\r?\n/)
    .map(line => line.trim()).filter(line => line.startsWith('SELECT='));
  if (selections.length !== 1 || !/^SELECT=[123]$/.test(selections[0])) throw new Error('Invalid selection.md');
  if (group === 'C') return;

  const retrieval = JSON.parse(readFileSync(join(output, 'retrieval.json'), 'utf8'));
  if (!Array.isArray(retrieval?.principles) || retrieval.principles.length !== brief.terms.length ||
      !brief.terms.every(id => retrieval.principles.includes(id) &&
        existsSync(join(input, 'library', 'principles', `${id}.md`)))) throw new Error('Invalid retrieval.json principles');
  if (group === 'E' && brief.challenge) {
    const lessons = JSON.parse(readFileSync(join(output, 'lessons.json'), 'utf8'));
    if (!Array.isArray(lessons) || lessons.length !== cards.length) throw new Error('Expected three lessons.json records');
    for (const card of [1, 2, 3]) {
      const lesson = lessons.find(item => item?.card === card);
      for (const field of ['misread', 'signal', 'adjust', 'transfer', 'remove']) requireText(lesson?.[field], `lessons.json card ${card} ${field}`);
    }
  }
}

function inspection(root, study, job) {
  const input = join(root, 'kits', job.id);
  const output = join(root, 'submissions', job.id);
  if (fingerprint(input) !== job.fingerprint) throw new Error(`Changed kit ${job.id}`);
  if (!existsSync(output)) return { status: 'missing' };
  try {
    const digest = fingerprint(output);
    const run = JSON.parse(readFileSync(join(output, 'run.json'), 'utf8'));
    if (run.batch !== study.batch || run.job !== job.id || run.model !== study.model || run.isolated !== true) {
      throw new Error('Wrong batch, job, model or non-isolated run');
    }
    const usage = { tokens: run.tokens, seconds: run.seconds, revisions: run.revisions };
    if (!Number.isSafeInteger(run.tokens) || run.tokens <= 0 || !Number.isFinite(run.seconds) || run.seconds <= 0 ||
        !Number.isSafeInteger(run.revisions) || run.revisions < 0) throw new Error('Invalid usage');
    if (run.seconds > study.protocol.budget.seconds || run.tokens > study.protocol.budget.tokens) {
      return { status: 'overBudget', usage, digest };
    }
    requireText(run.mechanic, 'mechanic');
    const v2 = study.protocol.version === 2;
    const brief = study.protocol.briefs.find(b => b.id === job.brief);
    if (v2 && 'CDEF'.includes(job.group)) checkExploration(input, output, job.group, brief);
    if (job.group === (v2 ? 'F' : 'D')) {
      for (const file of ['review.md', 'response.md']) requireText(readFileSync(join(output, file), 'utf8'), file);
      const args = ['-B', join(input, 'scripts/library.py'), 'check-deck', ...cards];
      if (brief.challenge) args.push('--lessons', 'lessons.json');
      const check = spawnSync(process.platform === 'win32' ? 'python' : 'python3', args, { cwd: output, encoding: 'utf8' });
      if (check.error) throw check.error;
      if (check.status !== 0) throw new Error(`Strict deck failed: ${check.stdout || check.stderr}`);
    }
    if (!v2 && job.group === 'F') {
      requireText(readFileSync(join(output, 'iteration.md'), 'utf8'), 'iteration');
      if (run.revisions < 1) throw new Error('Missing play iteration');
      for (const stage of ['before', 'after']) {
        const evidence = readFileSync(join(output, `${stage}.json`), 'utf8');
        const { inputs, observation } = JSON.parse(evidence);
        if (!Array.isArray(inputs) || !inputs.length) throw new Error(`Missing ${stage} inputs`);
        requireText(observation, `${stage} observation`);
      }
    }
    const html = readFileSync(join(output, 'index.html'));
    requireText(html.toString(), 'playable artifact');
    return { status: 'submitted', usage, mechanic: run.mechanic, digest, html };
  } catch (error) {
    return { status: 'invalid', error: error.message };
  }
}

export function inspect(root, study) {
  const seen = new Map();
  const rows = study.jobs.map(job => {
    const result = inspection(root, study, job);
    if (result.html) {
      const key = createHash('sha256').update(result.html).digest('hex');
      const duplicate = seen.get(key);
      if (duplicate) {
        duplicate.status = result.status = 'duplicate';
        delete duplicate.html;
        delete result.html;
      } else seen.set(key, result);
    }
    return { job, result };
  });
  return rows;
}

export function freeze(root, study, allowIncomplete) {
  const rows = inspect(root, study);
  if (!rows.some(row => row.result.html)) throw new Error('No eligible submissions');
  if (!allowIncomplete && rows.some(row => !row.result.html)) throw new Error('Incomplete batch. Inspect or freeze explicitly with --incomplete');
  const temp = mkdtempSync(join(root, '.freeze-'));
  try {
    const frozen = rows.map(({ job, result }) => {
      const { html, ...record } = result;
      if (!html) return { ...job, ...record };
      const code = randomUUID();
      writeFileSync(join(temp, `${code}.html`), html);
      return { ...job, ...record, code, htmlDigest: createHash('sha256').update(html).digest('hex') };
    });
    const key = { batch: study.batch, rows: frozen };
    writeFileSync(join(temp, 'key.json'), JSON.stringify(key));
    const build = createHash('sha256').update(JSON.stringify(key)).digest('hex');
    writeFileSync(join(temp, 'build'), build);
    renameSync(temp, join(root, 'frozen'));
    return { build, submitted: frozen.filter(row => row.code).length, total: frozen.length };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function loadFrozen(root, study) {
  const folder = join(root, 'frozen');
  const build = readFileSync(join(folder, 'build'), 'utf8');
  const bytes = readFileSync(join(folder, 'key.json'));
  const key = JSON.parse(bytes);
  if (key.batch !== study.batch || createHash('sha256').update(bytes).digest('hex') !== build) throw new Error('Frozen build changed');
  for (const row of key.rows) {
    if (!row.code) continue;
    const html = readFileSync(join(folder, `${row.code}.html`));
    if (createHash('sha256').update(html).digest('hex') !== row.htmlDigest) throw new Error('Frozen game changed');
  }
  return { build, rows: key.rows };
}

function shuffled(items) {
  for (let i = items.length - 1; i > 0; --i) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function ballot(root, study, frozen) {
  const id = randomUUID();
  const folder = join(root, 'blind', id);
  mkdirSync(folder, { recursive: true });
  const metrics = study.protocol.version === 2 ? study.protocol.metrics : null;
  const unanswered = () => Object.fromEntries(Object.keys(metrics).map(key => [key, null]));
  const groups = shuffled(study.protocol.briefs.map(({ id: brief, prompt, title }) => {
    const codes = shuffled(frozen.rows.filter(row => row.brief === brief && row.code).map(row => row.code));
    const games = codes.map(code => {
      const file = `${code}.html`;
      writeFileSync(join(folder, file), readFileSync(join(root, 'frozen', file)));
      if (metrics) return { code, played: false, ratings: unanswered(), reason: '' };
      return { code, played: false, continue: null, fit: null, reason: '' };
    });
    if (metrics) return { brief, prompt, title, games, picks: unanswered() };
    return { brief, prompt, games, pick: null };
  }));
  const template = { id, build: frozen.build, source: 'local-play', ...(metrics && { metrics }), groups };
  const data = JSON.stringify(template, null, 2);
  writeFileSync(join(folder, 'answers.json'), data);
  writeFileSync(join(root, `${id}.order.json`), data, { flag: 'wx' });
  return { id, folder };
}
