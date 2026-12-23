import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ballot, loadFrozen } from '../ablation/study.mjs';
import { fingerprint } from '../ablation/prepare.mjs';
import { validateBallot, summarize } from '../ablation/results.mjs';
import { checkBaseline, hash, json, protocol, root, save } from './stage.mjs';

// Build the comparison from the recorded stage files, never from the editable working games.
export const panel = join(root, 'panel');
const sequence = ['start', 'design', 'V1', 'diagnosis', 'V2', 'done'];
function freezePairs() {
  const { batch, digest, registered } = checkBaseline();
  if (existsSync(panel)) throw Error('本批已封样');
  const tmp = mkdtempSync(join(root, '.panel-'));
  try {
    const frozen = join(tmp, 'frozen');
    mkdirSync(frozen);
    const rows = [], evidence = [];
    for (const { id } of protocol.briefs) {
      const dir = join(root, id);
      const stages = Object.fromEntries(sequence.map(name => [name, json(join(dir, `${name}.json`))]));
      const seconds = {};
      let last = Date.parse(registered);
      for (const name of sequence) {
        const at = Date.parse(stages[name].at);
        if (stages[name].stage !== name || !(at >= last)) throw Error(`阶段顺序错误 ${id}/${name}`);
        if (name !== 'start') seconds[name] = (at - last) / 1000;
        last = at;
      }
      const records = {};
      for (const name of ['design-notes', 'findings', 'report']) {
        const file = join(dir, name + '.json');
        if (!Object.keys(json(file)).length) throw Error(`缺少记录 ${id}/${name}`);
        records[name] = hash(readFileSync(file));
      }
      evidence.push({ id, seconds, records });
      for (const group of Object.keys(protocol.treatments)) {
        const html = readFileSync(join(dir, group, 'index.html'));
        const htmlDigest = hash(html);
        if (htmlDigest !== stages[group].digest || html.length !== stages[group].bytes || rows.some(r => r.htmlDigest === htmlDigest)) {
          throw Error(`封样有误或重复 ${id}/${group}`);
        }
        const code = randomUUID();
        writeFileSync(join(frozen, code + '.html'), html);
        rows.push({ brief: id, group, code, status: 'submitted', htmlDigest, bytes: html.length,
          sourceDigest: fingerprint(join(dir, group, 'source')) });
      }
    }
    save(join(tmp, 'study.json'), { batch, digest, protocol });
    save(join(tmp, 'evidence.json'), evidence);
    save(join(frozen, 'key.json'), { batch, rows });
    const build = hash(readFileSync(join(frozen, 'key.json')));
    writeFileSync(join(frozen, 'build'), build);
    createOrder(tmp);
    renameSync(tmp, panel);
    return { build, games: rows.length, pairs: evidence.length, baseline: digest };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function openStudy(dir, expectedProtocol) {
  const study = json(join(dir, 'study.json'));
  if (!isDeepStrictEqual(study.protocol, expectedProtocol)) throw Error('题目或口径已变更');
  return { study, frozen: loadFrozen(dir, study) };
}

// One order per panel. The automated browser exercise creates its own panel in a temporary directory.
export function createOrder(dir, expectedProtocol = protocol) {
  const { study, frozen } = openStudy(dir, expectedProtocol);
  const { id } = ballot(dir, study, frozen);
  const orderFile = join(dir, `${id}.order.json`);
  save(join(dir, 'order.json'), { id, digest: hash(readFileSync(orderFile)) });
}

function validate(order, response) {
  // Overall preference is a separate paired choice, never an inferred average of individual ratings.
  const groups = response.groups.map(({ overall, ...group }, i) => {
    if (overall !== null && (!group.games.every(g => g.played) ||
        !['tie', 'none', ...order.groups[i].games.map(g => g.code)].includes(overall))) throw Error('总体偏好无效');
    if (group.games.some(g => g.reason.length > 800)) throw Error('评语过长');
    return group;
  });
  validateBallot(order, { ...response, groups });
}

export function openPanel(dir, expectedProtocol = protocol) {
  const { frozen } = openStudy(dir, expectedProtocol);
  const { id, digest } = json(join(dir, 'order.json'));
  const orderFile = join(dir, `${id}.order.json`);
  if (hash(readFileSync(orderFile)) !== digest) throw Error('匿名顺序已变化');
  const order = json(orderFile);
  if (order.id !== id || order.build !== frozen.build) throw Error('样本与答卷不匹配');
  const folder = join(dir, 'blind', id);
  const games = new Map();
  for (const { code, htmlDigest } of frozen.rows) {
    const bytes = readFileSync(join(folder, code + '.html'));
    if (hash(bytes) !== htmlDigest) throw Error('试玩文件与封样不匹配');
    games.set('/game/' + code, bytes);
  }
  const draft = join(folder, 'answers.json');
  const lockedFile = join(dir, id + '.locked.json');
  const blank = { ...order, groups: order.groups.map(g => ({ ...g, overall: null })) };
  function current() {
    const locked = existsSync(lockedFile);
    const bytes = readFileSync(locked ? lockedFile : draft);
    const response = JSON.parse(bytes);
    if (!locked && isDeepStrictEqual(response, order)) {
      return { locked, revision: hash(bytes), answer: structuredClone(blank) };
    }
    validate(order, response);
    return { locked, revision: hash(bytes), answer: response };
  }
  function apply(op) {
    const { locked, revision, answer } = current();
    if (locked || revision !== op.revision) return null;
    const group = answer.groups[op.group];
    if (op.action === 'lock') {
      validate(order, answer);
      save(lockedFile, answer);
    } else {
      if (!Number.isInteger(op.group) || !group) throw Error('题目无效');
      if (op.action === 'rate') {
        const game = group.games[op.index];
        if (!Number.isInteger(op.index) || !game || game.code !== op.code) throw Error('作品无效');
        Object.assign(game, { played: true, reason: op.reason.trim(), ratings: op.ratings });
      } else if (op.action === 'pick' && group.games.every(g => g.played)) {
        if (op.metric === 'overall') group.overall = op.pick;
        else if (Object.hasOwn(group.picks, op.metric)) group.picks[op.metric] = op.pick;
        else throw Error('评价项无效');
      } else throw Error('操作无效');
      validate(order, answer);
      writeFileSync(draft + '.tmp', JSON.stringify(answer, null, 2));
      renameSync(draft + '.tmp', draft);
    }
    return current();
  }
  function reveal() {
    const { locked, answer } = current();
    if (!locked) throw Error('尚未锁票，不能揭盲');
    const result = summarize(frozen.rows, [answer]);
    for (const brief of result.briefs) {
      const group = answer.groups.find(g => g.brief === brief.id);
      const identity = code => frozen.rows.find(row => row.code === code)?.group ?? code;
      brief.order = group.games.map(g => identity(g.code));
      brief.overall = identity(group.overall);
    }
    return { build: frozen.build, ...result };
  }
  return { games, current, apply, reveal };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const cmd = process.argv[2];
  if (cmd === 'freeze') console.log(freezePairs());
  else if (cmd === 'reveal') console.log(JSON.stringify(openPanel(panel).reveal(), null, 2));
  else if (cmd === 'status') {
    const { locked, answer } = openPanel(panel).current();
    const games = answer.groups.flatMap(g => g.games);
    console.log({ locked, played: games.filter(g => g.played).length, total: games.length });
  } else throw Error('Usage: node experiments/field-trial/trial.mjs freeze|status|reveal');
}
