import { randomInt, randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { readJson, saveJson } from '../../play-evidence/evidence.mjs';
import { digest } from '../../play-evidence/measurements.mjs';
import { freezePair, revealPair, studyPlan } from './evaluate.mjs';

const usage = `node scripts/authoring-bench/index.mjs judgment
  prepare PLAN.json NEW_DIR FIRST_FILE SECOND_FILE [ORIGINAL_FILE]
  freeze DIR PRIVATE_SHA256 BEFORE.json AFTER.json
  reveal DIR FREEZE_SHA256 BALLOT.json`;
const hash = data => digest(JSON.stringify(data));
const checksum = file => digest(readFileSync(file));

function prepare([planFile, dir, ...works]) {
  const plan = studyPlan(readJson(planFile));
  const revise = plan.mode === 'revise';
  if (works.length !== (revise ? 3 : 2)) throw new Error(usage);
  const suffix = extname(works[0]).toLowerCase();
  if (!/^\.[a-z0-9]+$/.test(suffix) || !works.every(file => extname(file).toLowerCase() === suffix)) throw new Error('同题须交相同格式的独立文件');
  for (const file of works) {
    const stat = statSync(file);
    if (!stat.isFile() || !stat.size) throw new Error('需要非空的作品文件');
  }
  const order = randomInt(2) ? ['B', 'A'] : ['A', 'B'];
  const publicDir = join(dir, 'blind');
  mkdirSync(dirname(resolve(dir)), { recursive: true });
  mkdirSync(dir);
  mkdirSync(publicDir);
  const labels = revise ? ['A', 'B', 'original'] : ['A', 'B'];
  const files = {};
  for (const code of labels) {
    const copy = join(publicDir, code + suffix);
    copyFileSync(works[code === 'original' ? 2 : order.indexOf(code)], copy);
    files[code] = checksum(copy);
  }
  const packet = { id: randomUUID(), prompt: plan.prompt, scope: plan.scope, suffix, files };
  const packetSha256 = hash(packet);
  saveJson(join(publicDir, 'task.json'), { ...packet, packetSha256 });
  saveJson(join(dir, 'private.json'), { plan, order, packetSha256, files });
  const blank = { seen: false, keep: null, ...(revise && { fix: null, protect: null, evidence: '' }) };
  saveJson(join(dir, 'ballot.json'), { packetSha256, consented: false, pick: 'unknown', distinct: null,
    ...Object.fromEntries(labels.map(code => [code, blank])) });
  return { publicDir, packetSha256, privateSha256: checksum(join(dir, 'private.json')) };
}

function verify(dir) {
  const study = readJson(join(dir, 'private.json'));
  const { packetSha256, ...packet } = readJson(join(dir, 'blind', 'task.json'));
  if (packetSha256 !== study.packetSha256 || hash(packet) !== packetSha256 || packet.prompt !== study.plan.prompt ||
      packet.scope !== study.plan.scope || !/^\.[a-z0-9]+$/.test(packet.suffix) || hash(packet.files) !== hash(study.files)) throw new Error('匿名材料已变更');
  for (const code of study.plan.mode === 'revise' ? ['A', 'B', 'original'] : ['A', 'B']) {
    if (checksum(join(dir, 'blind', code + packet.suffix)) !== study.files[code]) throw new Error('作品已变更');
  }
  return study;
}

function main([command, ...args]) {
  if (!command || command === '--help') return usage;
  if (command === 'prepare' && [4, 5].includes(args.length)) return prepare(args);
  if (!['freeze', 'reveal'].includes(command) || args.length !== (command === 'freeze' ? 4 : 3)) throw new Error(usage);
  const [dir, expected, first, second] = args;
  const study = verify(dir), path = join(dir, 'frozen.json');
  if (command === 'freeze') {
    if (checksum(join(dir, 'private.json')) !== expected) throw new Error('题面或分组已变更');
    const trials = freezePair(study, readJson(first), readJson(second));
    saveJson(path, { studySha256: hash(study), trials });
    return { freezeSha256: checksum(path) };
  }
  const frozen = readJson(path);
  if (checksum(path) !== expected || frozen.studySha256 !== hash(study)) throw new Error('题面、封存摘要或作答不匹配');
  return revealPair(study, frozen.trials, readJson(first));
}

try {
  const result = main(process.argv.slice(2));
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
