import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { analyzeAnswer } from './answers.mjs';
import { briefs, buildId, catalog, protocol, root, slots } from './catalog.mjs';

if (protocol.version !== 2) throw Error('本问卷只适用于 V3.1，请运行 npm run report:blind:v31');
const directory = resolve(root, '../../test-results/playoffs/players', buildId);
const results = [], excluded = {};
for (const file of existsSync(directory) ? readdirSync(directory).sort() : []) {
  if (!file.endsWith('.json')) continue;
  let answer;
  try {
    answer = JSON.parse(readFileSync(join(directory, file), 'utf8'));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    excluded.unreadable = (excluded.unreadable ?? 0) + 1;
    continue;
  }
  const result = analyzeAnswer(answer, { buildId, briefs, slots, catalog });
  if (result.excluded) excluded[result.excluded] = (excluded[result.excluded] ?? 0) + 1;
  else results.push(result);
}
console.log(JSON.stringify({ source: 'local-play', build: buildId, status: results.length ? 'answered' : 'awaiting_human',
  scope: '每份锁定答卷独立统计。复玩意愿以内容更丰富为前提，无法推断实际留存或独立人数。',
  attempts: 'retry 与 new 仅统计已操作的新尝试。firstChanged 为原局重试在共同长度内首次不同的步号。',
  responses: results.length, excluded, results }, null, 2));
