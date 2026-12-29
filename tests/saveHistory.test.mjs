import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import { createVersionedSaveStore } from '@game-kit/plugin-runtime/pure';
import { verifySaveHistory } from '../scripts/content-verification/save-history.mjs';

// Another game supplies a recorded envelope directly. No checkout, package aliases or Outpost fields in the contract.
const key = 'harbor.contract';
const versions = { formatVersion: 3, gameVersion: '1.4', contentVersion: 'pier-a' };
const currentVersions = { ...versions, gameVersion: '1.5', contentVersion: 'pier-b' };
const before = { job: 'north', due: 7, coins: 2 };
const after = { job: 'north', due: 0, coins: 9 };
const sample = {
  key, versions, raw: JSON.stringify({ ...versions, state: before }), before,
  steps: [{ action: 'collect', events: ['paid'], after }],
};
const project = {
  createMemoryStorage,
  current: { versions: currentVersions, open: storage => createVersionedSaveStore({
    key, ...currentVersions, getStorage: () => storage, validate: value => value.job ? value : null,
  }) },
  observe: state => state,
  step: (state, action) => action === 'collect' && state.due
    ? { state: { ...state, coins: state.coins + state.due, due: 0 }, events: ['paid'] }
    : { state, events: [] },
};

describe('isolated save history', () => {
  it('accepts a same-format game/content change but catches a valid-looking swapped debt and misidentified history', () => {
    const receipt = verifySaveHistory(sample, project);
    expect(receipt.direct.checkpoints[0].after).toEqual(after);
    expect(receipt.direct.downgrade).toBe('unverified');
    const swapped = JSON.stringify({ ...versions, state: { ...before, due: 9 } });
    expect(() => verifySaveHistory({ ...sample, raw: swapped }, project)).toThrow('承诺不符');
    for (const field of Object.keys(versions)) {
      const wrong = { ...versions, [field]: field === 'formatVersion' ? 2 : 'other' };
      expect(() => verifySaveHistory({ ...sample, versions: wrong }, project)).toThrow('版本');
    }
    const staleWriter = { ...project.current, versions };
    expect(() => verifySaveHistory(sample, { ...project, current: staleWriter })).toThrow('版本');
  });

  it('rejects a no-op continuation and duplicate grants even when a second payment emits no event', () => {
    expect(() => verifySaveHistory({ ...sample, steps: [] }, project)).toThrow('下一步');
    expect(() => verifySaveHistory(sample, { ...project, step: state => ({ state, events: ['paid'] }) })).toThrow('续玩结果');
    const step = (state, action) => {
      if (state.due) return project.step(state, action);
      state.coins += 7;
      return { state, events: [] };
    };
    expect(() => verifySaveHistory(sample, { ...project, step })).toThrow('重复领取');
  });

  it('catches destructive future-slot protection even if the writer reports refusing to save', () => {
    const current = { ...project.current, open(storage) {
      const store = project.current.open(storage);
      return { ...store, save(state) {
        if (store.save(state)) return true;
        storage.removeItem(key);
        return false;
      } };
    } };
    expect(() => verifySaveHistory(sample, { ...project, current })).toThrow('改写了未来档');
  });

  it('loads real v1 directly and via archived v2, and preserves its own v2 price and convoy across current rules', ctx => {
    const script = resolve(import.meta.dirname, '../games/p1-2d-outpost/verification/save-history.mjs');
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 10000 });
    if (result.status === 2) {
      const report = JSON.parse(result.stdout);
      expect(report.status).toBe('unverified');
      ctx.skip(report.reason);
    }
    expect(result.status, result.stderr || result.error?.message).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({ status: 'passed', releaseBuild: 'unverified', historicalReplay: 'unverified' });
    const [first, second] = report.historicalRules;
    expect(first.direct.hops.map(hop => hop.status)).toEqual(['migrated']);
    expect(first.staged.hops.map(hop => hop.status)).toEqual(['migrated', 'ok']);
    expect(first.staged.checkpoints).toEqual(first.direct.checkpoints);
    expect(first.direct.downgrade).toBe('protected');
    expect(first.direct.checkpoints[0].after).toMatchObject({ cost: 15, gold: 25, bag: ['relic-compass'] });
    expect(second.direct.hops.map(hop => hop.status)).toEqual(['ok']);
    expect(second.direct.restored.event.hullDelta).toBe(-1);
    expect(second.direct.checkpoints[1].after).toMatchObject({ cost: 13, gold: 53, hull: 13, event: null });
    expect(report.simulatedContent.direct.checkpoints[0].after).toMatchObject({ cost: 12, gold: 28 });
    expect(report.syntheticCompensation.direct.checkpoints[0].after).toMatchObject({ gold: 35,
      migrationLog: ['deleted_item_compensated:removed-trinket'] });
  }, 12000);
});
