import { readResponses } from '../host.mjs';
import { buildId, context, protocol } from './catalog.mjs';
import { analyze } from './results.mjs';

const { results, excluded } = readResponses(buildId, session => analyze(session, buildId, context));
console.log(JSON.stringify({ source: 'local-play', build: buildId, status: results.length ? 'observed' : 'awaiting_human',
  scope: protocol.primary, votes: 'pick 为现在想再玩，idea 为值得继续做，comment 是自由描述。',
  after: '按同款前局胜、负或未完分别列次数及后续重试、换局。包括最后一局，不要求紧接着玩，未再开不推断原因。',
  timing: '按 60 帧游戏秒，包含选牌，暂停不计时。组内顺序为展示位置，不代表试玩顺序。',
  responses: results.length, excluded, results }, null, 2));
