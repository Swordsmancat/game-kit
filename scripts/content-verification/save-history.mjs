import assert from 'node:assert/strict';
import { digest } from '../play-evidence/measurements.mjs';

function envelope(raw, expected) {
  const { formatVersion, gameVersion, contentVersion, state } = JSON.parse(raw);
  assert.ok(Number.isSafeInteger(formatVersion) && formatVersion > 0);
  assert.ok(typeof gameVersion === 'string' && gameVersion && typeof contentVersion === 'string' && contentVersion);
  const versions = { formatVersion, gameVersion, contentVersion };
  assert.deepEqual(versions, expected, '存档的格式、游戏或内容版本与样本登记不符');
  return { versions, state, sha256: digest(raw) };
}

// Trusted project code supplies a VersionedSaveStore factory per generation, a projection
// of player promises, and independently recorded checkpoints for one-shot actions.
// The sample is data only: no paths, executable steps or access to the host's real slots.
export function verifySaveHistory({ raw, key, versions, before, steps }, {
  createMemoryStorage, current, observe, step, via = [], previous,
}) {
  assert.ok(typeof raw === 'string' && typeof key === 'string' && key);
  assert.ok(steps.length, '缺少读档后的下一步');
  const original = envelope(raw, versions);

  function route(intermediate) {
    const storage = createMemoryStorage({ [key]: raw });
    const read = () => storage.getItem(key);
    const hops = [];
    let from = original.versions;

    function load(reader, status) {
      const bytes = read();
      const result = reader.open(storage).load();
      assert.equal(read(), bytes, '读取时改写了原档');
      assert.equal(result.status, status, result.reason);
      assert.equal(result.formatVersion, reader.versions.formatVersion);
      assert.notEqual(result.state, null);
      return result.state;
    }

    function roundTrip(reader, state) {
      assert.equal(reader.open(storage).save(state), true, '保存失败');
      const saved = envelope(read(), reader.versions);
      assert.deepEqual(saved.state, state, '写入进度与实际进度不同');
      const restored = load(reader, 'ok');
      assert.deepEqual(restored, saved.state, '重开后进度变化');
      return restored;
    }

    function upgrade(reader) {
      const status = from.formatVersion < reader.versions.formatVersion ? 'migrated' : 'ok';
      const state = load(reader, status);
      from = reader.versions;
      hops.push({ status, ...from });
      return state;
    }

    for (const reader of intermediate) roundTrip(reader, upgrade(reader));
    let state = upgrade(current);
    const restored = observe(state);
    assert.deepEqual(restored, before, '读档后的承诺不符');
    const checkpoints = [];
    for (const { action, events, after } of steps) {
      assert.notDeepEqual(after, observe(state), '续玩必须有可观察的变化');
      const result = step(state, action);
      assert.deepEqual(result.events, events, '续玩事件不符');
      const actual = observe(result.state);
      assert.deepEqual(actual, after, '续玩结果不符');
      state = roundTrip(current, result.state);
      state = roundTrip(current, state);
      assert.deepEqual(observe(state), after, '重复保存后承诺不符');
      const snapshot = structuredClone(state);
      assert.deepEqual(step(state, action), { state: snapshot, events: [] }, '重开后可重复领取或扣费');
      checkpoints.push({ action, events: result.events, after: actual, sha256: digest(read()) });
    }

    function protect(reader, bytes, candidate) {
      const copy = createMemoryStorage({ [key]: bytes });
      const store = reader.open(copy);
      const rejected = store.load();
      assert.equal(rejected.status, 'incompatible_future');
      assert.equal(rejected.state, null);
      assert.equal(copy.getItem(key), bytes, '读取未来档时改写了原件');
      assert.equal(store.save(candidate), false, '错误允许覆盖未来档');
      assert.equal(copy.getItem(key), bytes, '拒绝覆盖后仍改写了未来档');
      return copy;
    }
    const saved = read();
    const future = JSON.stringify({ ...JSON.parse(saved), formatVersion: current.versions.formatVersion + 1 });
    protect(current, future, state);
    if (previous) {
      const copy = protect(previous, saved, original.state);
      const resumed = current.open(copy).load();
      assert.equal(resumed.status, 'ok');
      assert.deepEqual(resumed.state, state, '旧版拒读后无法恢复新版进度');
    }
    return { hops, restored, checkpoints, syntheticFuture: 'protected',
      downgrade: previous ? 'protected' : 'unverified' };
  }

  const direct = route([]);
  const staged = via.length ? route(via) : undefined;
  return { key, versions: original.versions, sha256: original.sha256, direct, staged };
}
