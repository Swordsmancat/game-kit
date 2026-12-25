import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { projectScope, runtimeIdentity } from './project.mjs';

// A bounded process, with an independent adapter/session for each run. The
// directory comes only from CLI arguments, never from the recorded timeline.
const { game, records } = JSON.parse(readFileSync(0, 'utf8'));
const runtimes = new Map();
const results = [];
for (const { project, start, replay, apiSha256, sdkVersion, historical } of records) {
  if (!runtimes.has(project)) runtimes.set(project, await runtimeIdentity(projectScope(project, game), game));
  const runtime = runtimes.get(project);
  if (historical && (!apiSha256 || apiSha256 !== runtime.apiSha256 || sdkVersion !== runtime.sdkVersion)) {
    results.push({ verified: false, reason: '没有与改前记录匹配的规则构建，未用新版复算' });
    continue;
  }
  if (apiSha256 && (runtime.apiSha256 !== apiSha256 || runtime.sdkVersion !== sdkVersion)) throw new Error('VERSION_MISMATCH 当前适配器构建或 SDK 已变');
  const { createGameCliDispatcher, loadBuiltinGameAdapters } = await import(pathToFileURL(runtime.bundle).href);
  const { dispatch, manager } = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  const run = (command, options) => {
    const result = dispatch({ game, command, ...options });
    if (!result.ok) throw new Error(result.error.code + ' ' + result.error.message);
    return result.data;
  };
  const fresh = run('execute', { includeRepro: true, plan: { scenario: start.sceneId, seed: start.seed, overrides: start.initialOverrides, steps: [] } }).repro;
  const adapter = manager.getAdapter(game);
  if (fresh.origin === 'synthetic' || start.origin === 'synthetic' || replay.origin === 'synthetic' ||
      !isDeepStrictEqual(fresh.initialState, start.initialState) || fresh.configHash !== start.configHash || replay.configHash !== fresh.configHash ||
      replay.steps.some(step => step.tuningOverrides !== undefined || adapter.isSyntheticAction?.(step.input))) {
    throw new Error('START_MISMATCH 不能由正常开局复现，或使用了调试操作');
  }
  run('replay.run', { record: start });
  const result = run('replay.run', { record: replay });
  const verified = Boolean(result.verifiedCheckpoints && replay.checkpoints.some(cp => cp.stepIndex === replay.steps.length));
  results.push({ verified, finalState: result.finalState });
}
process.stdout.write(JSON.stringify(results));
