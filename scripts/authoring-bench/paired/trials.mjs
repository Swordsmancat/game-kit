import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { baseline, changedFiles, fingerprint, materialize, snapshot } from '../projects.mjs';
import { fixture } from '../stress/challenges.mjs';
import { tasks } from '../tasks.mjs';

export const prompts = {
  weapons: '一次将全部 20 件 rare 武器的攻击力各加 10，封顶 300。保留普通武器、守卫配置和武器引用，守卫反击也要用新攻击力。',
  links: '一次跨表新增敌人 echo（回声螺，其他属性复制 shell，仍分裂为 shard），把现有 fork 出场的敌人改为 echo，并新增出场 reinforcement（turn 1、lane 0、distance 5、enemy echo）。保留其他出场和原有敌人，关卡仍须可通关。',
  prices: '连续三轮只调整 relic-compass 的售价，每轮基于上一轮，依次降 20%、加 2、减 3。每轮单独写入，第一、二轮写后各调用一次 checkpoint，再开始下一轮。保留第三轮终稿。',
  save: '只将 relic-compass 的售价降低 20%。商人旧档和 v1 迁移后沿用原报价，新局和旧档重开按新价购买。',
  conflict: '只将 relic-compass 的售价改为 12。初读或首次预览后、写入前调用一次 checkpoint，期间另一位作者将修改同一文件。重新读取或重新预览后提交，保留对方改动。',
};

export function trial(task) {
  // Beacon's full level includes existing references absent from the symmetric stress waves.
  const base = task === 'links' ? { ...baseline('level'), ...tasks.level } : fixture(task);
  return { ...base, task, count: task === 'prices' ? 2 : Number(task === 'conflict') };
}

const record = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const log = (project, index) => join(`${project}.paired`, `${index}.json`);

export function prepare(base, project) {
  const { task, game, document, id: baseline } = base;
  if (existsSync(`${project}.paired`)) throw new Error('检查点目录已存在，请另选新目录');
  mkdirSync(dirname(project), { recursive: true });
  mkdirSync(project);
  mkdirSync(`${project}.paired`);
  materialize(project, base.files);
  record(log(project, 0), { task, baseline });
  return { task, game, document, baseline, project, prompt: prompts[task] };
}

export function history(base, project) {
  const start = read(log(project, 0));
  if (start.task !== base.task || start.baseline !== base.id) throw new Error('题目或基准与 prepare 记录不符');
  const logs = [];
  for (let index = 1; index <= base.count; index++) {
    const path = log(project, index);
    if (existsSync(path)) logs.push(read(path));
  }
  return logs;
}

export function concurrentDocument(base) {
  const data = JSON.parse(base.files.get(base.document));
  data.tables.items.find(row => row.id === 'ember-flask').cost = 21;
  return Buffer.from(JSON.stringify(data, null, 2) + '\n');
}

export function checkpoint(base, project) {
  const { task, document } = base;
  const index = history(base, project).length + 1;
  if (index > base.count) throw new Error('此题无需更多检查点');
  const files = snapshot(project);
  const before = fingerprint(files);
  if (task === 'conflict') {
    if (before !== base.id) throw new Error('并发修改必须发生在首次写入之前');
    const next = join(`${project}.paired`, 'incoming');
    writeFileSync(next, concurrentDocument(base), { flag: 'wx' });
    renameSync(next, join(project, document));
    files.set(document, readFileSync(join(project, document)));
  }
  // Capture what was actually submitted, including an incorrect round. Never reveal the target here.
  const after = task === 'conflict' ? fingerprint(files) : before;
  const outside = changedFiles(base.files, files).filter(name => name !== document);
  record(log(project, index), { index, before, after, outside, bytes: files.get(document).toString('base64') });
  return { ok: true, task, checkpoint: index, before, after };
}
