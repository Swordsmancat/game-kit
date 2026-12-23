import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareGameKitBundle } from '../gameKitBuild.mjs';

// One bounded worker per comparison. Each replay gets fresh adapter and session state.
const { game, records } = JSON.parse(readFileSync(0, 'utf8'));
const bundle = await prepareGameKitBundle(resolve(import.meta.dirname, '../..'), 'api', game);
const { createGameCliDispatcher, loadBuiltinGameAdapters } = await import(pathToFileURL(bundle).href);
const results = records.map(record => {
  const { dispatch } = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  const result = dispatch({ command: 'replay.run', game, record });
  if (!result.ok) throw new Error(result.error.code + ' ' + result.error.message);
  const verified = Boolean(result.data.verifiedCheckpoints && record.checkpoints?.some(cp => cp.stepIndex === record.steps.length));
  return { verified, finalState: result.data.finalState };
});
process.stdout.write(JSON.stringify(results));
