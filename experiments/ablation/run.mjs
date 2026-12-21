import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { prepare, readProtocol } from './prepare.mjs';
import { inspect, freeze, loadFrozen, ballot } from './study.mjs';
import { validateBallot, summarize } from './results.mjs';

function run(command, directory, option, ...extra) {
  const v2 = command === 'prepare' && extra.length === 1 && extra[0] === '--v2';
  if (!directory || (extra.length && !v2) || !['prepare', 'status', 'freeze', 'ballot', 'lock', 'reveal'].includes(command) ||
      (option && !['prepare', 'freeze', 'lock'].includes(command)) ||
      (command === 'freeze' && option && option !== '--incomplete')) {
    throw new Error('Usage: node experiments/ablation/run.mjs prepare|status|freeze|ballot|lock|reveal <directory> [model [--v2]|--incomplete|id]');
  }
  const root = resolve(directory);
  if (command === 'prepare') {
    if (existsSync(root)) throw new Error('Choose a new directory for each batch');
    if (option === '--v2') throw new Error('Specify a pinned model version before --v2');
    return prepare(root, option, v2 ? 2 : 1);
  }
  const manifest = readFileSync(join(root, 'study.json'));
  const registration = readFileSync(join(root, 'registration'), 'utf8');
  if (createHash('sha256').update(manifest).digest('hex') !== registration) throw new Error('Changed study registration');
  const study = JSON.parse(manifest);
  const registered = readProtocol(study.protocol.version);
  if (!isDeepStrictEqual(study.protocol, registered)) throw new Error('Protocol changed. Use the registered revision.');
  const isFrozen = existsSync(join(root, 'frozen'));
  if (command === 'freeze') {
    if (isFrozen) throw new Error('Study already frozen');
    return freeze(root, study, option === '--incomplete');
  }
  if (command === 'status' && !isFrozen) {
    const rows = inspect(root, study).map(({ job, result }) => ({ ...job, status: result.status, error: result.error }));
    return { status: 'collecting', batch: study.batch, model: study.model, rows };
  }
  const frozen = loadFrozen(root, study);
  const revealed = join(root, 'revealed');
  const closed = existsSync(revealed);
  if (closed && command !== 'reveal' && command !== 'status') throw new Error('Study already revealed');
  if (command === 'ballot') return ballot(root, study, frozen);
  if (command === 'lock') {
    if (!/^[0-9a-f-]{36}$/.test(option)) throw new Error('Missing ballot ID');
    const expected = JSON.parse(readFileSync(join(root, `${option}.order.json`), 'utf8'));
    const folder = join(root, 'blind', option);
    const response = JSON.parse(readFileSync(join(folder, 'answers.json'), 'utf8'));
    if (expected.build !== frozen.build || expected.id !== option) throw new Error('Wrong ballot build');
    validateBallot(expected, response);
    for (const group of expected.groups) {
      for (const { code } of group.games) {
        const file = `${code}.html`;
        if (!readFileSync(join(folder, file)).equals(readFileSync(join(root, 'frozen', file)))) throw new Error('Changed playable');
      }
    }
    writeFileSync(join(root, `${option}.locked.json`), JSON.stringify(response), { flag: 'wx' });
    return { locked: option };
  }
  const votes = readdirSync(root).filter(name => name.endsWith('.locked.json')).map(name => {
    const response = JSON.parse(readFileSync(join(root, name), 'utf8'));
    const expected = JSON.parse(readFileSync(join(root, name.replace('.locked.', '.order.')), 'utf8'));
    if (expected.build !== frozen.build) throw new Error('Incorrect build');
    validateBallot(expected, response);
    return response;
  });
  const info = { batch: study.batch, model: study.model, build: frozen.build, ballots: votes.length };
  if (command === 'status' && !closed) return { ...info, status: votes.length ? 'blinded' : 'awaiting_human' };
  if (!votes.length) throw new Error('No locked human feedback');
  if (!closed) writeFileSync(revealed, frozen.build, { flag: 'wx' });
  return { ...info, status: 'revealed', ...summarize(frozen.rows, votes) };
}

try {
  console.log(JSON.stringify(run(...process.argv.slice(2)), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
