import { readResponses } from '../host.mjs';
import { buildId, context, protocol } from './catalog.mjs';
import { analyze } from './results.mjs';

const { results, excluded } = readResponses(buildId, session => analyze(session, buildId, context));
console.log(JSON.stringify({ source: 'local-play', build: buildId, status: results.length ? 'observed' : 'awaiting_human',
  scope: protocol.primary, timing: '间隔从开局到最后存档，含首尾。秒按实际模拟帧计，未结束的局保留当前状态。',
  responses: results.length, excluded, results }, null, 2));
