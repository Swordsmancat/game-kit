import { execFile } from 'node:child_process';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const root = resolve(import.meta.dirname, '../..');

export async function verifyReplay(dir, run) {
  const { stdout } = await promisify(execFile)(process.execPath,
    ['scripts/game-kit.mjs', 'replay', 'run', '--game', run.game, '--record', join(dir, 'replay.json')],
    { cwd: root, timeout: 15000, maxBuffer: 16 << 20 }).catch(error => {
    if (!error.stdout) throw error;
    return error;
  });
  const result = JSON.parse(stdout);
  if (!result.ok) throw new Error(`${result.error.code} ${result.error.message}`);
  if (!result.data.verifiedCheckpoints) run.warnings.push('没有可核对的检查点');
  return result.data.finalState;
}
