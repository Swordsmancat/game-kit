import { readResponses } from '../../host.mjs';
import { catalog, buildId, learning, protocol } from './catalog.mjs';
import { analyzeSession, continuation } from './results.mjs';

const { results, excluded } = readResponses(buildId, s => analyzeSession(s,
  { catalog, buildId, describeAttempt: learning.api.describeAttempt }));
console.log(JSON.stringify({ source: 'local-play', build: buildId, instrumentation: learning.digest,
  status: results.length ? 'observed' : 'awaiting_human', scope: protocol.primary, learning: learning.api.evidence,
  responses: results.length, excluded, continuation: continuation(results, catalog), results }, null, 2));
