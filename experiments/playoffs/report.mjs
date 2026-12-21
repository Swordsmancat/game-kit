import { analyzeAnswer } from './answers.mjs';
import { briefs, buildId, catalog, protocol, slots } from './catalog.mjs';
import { bundle } from './modules.mjs';
import { readResponses } from './host.mjs';
import { learningSource } from './v32/learning.mjs';

if (protocol.version !== 2) throw Error('请指定带复玩问卷的版本 --v31 或 --v32');
const learning = protocol.edition === 'v32'
  ? await bundle(learningSource(Object.keys(slots).filter(key => slots[key].condition === 'kit')))
  : null;
const { results, excluded } = readResponses(buildId, answer => analyzeAnswer(answer,
  { buildId, briefs, slots, catalog, learning: learning?.api }));
console.log(JSON.stringify({ source: 'local-play', build: buildId, status: results.length ? 'answered' : 'awaiting_human',
  learning: learning && { ...learning.api.evidence, instrumentation: learning.digest },
  scope: '每份锁定答卷独立统计。复玩意愿以内容更丰富为前提，无法推断实际留存或独立人数。',
  attempts: 'retry 与 new 仅统计已操作的新尝试。firstChanged 为原局重试在共同长度内首次不同的步号。',
  responses: results.length, excluded, results }, null, 2));
