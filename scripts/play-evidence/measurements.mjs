import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Only a trusted project driver can issue a receipt. Input files are optional sidecars:
// neither replay nor comparison opens a path supplied by a measurement or a recording.
export function measurementWriter(dir, game, project, generation) {
  const receipts = [];
  function measure(kind, input, observedGeneration) {
    if (!['readability', 'decision', 'fun-lab'].includes(kind)) throw new Error('未知测量类型');
    if (!Number.isSafeInteger(generation) || generation !== observedGeneration) throw new Error('测量与录制代次不符');
    if (!input || typeof input.build !== 'string' || !input.build.trim() || input.measurement !== undefined ||
        (input.game !== undefined && input.game !== game)) throw new Error('测量缺少构建声明、项目不同或已封存');
    const measurement = { id: randomUUID(), project: project ?? null, generation };
    const bytes = Buffer.from(JSON.stringify({ ...input, game, measurement }) + '\n');
    const path = join(dir, `${kind}-${receipts.length + 1}.json`);
    writeFileSync(path, bytes, { flag: 'wx' });
    receipts.push({ kind, ...measurement, sha256: digest(bytes) });
    return path;
  }
  return { receipts, measure };
}
