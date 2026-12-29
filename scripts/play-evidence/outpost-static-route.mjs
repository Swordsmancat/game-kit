import assert from 'node:assert/strict';

// Project-owned expectations. Use only the visible badges and the ordinary buttons.
export default {
  id: 'p1-2d-outpost/convoy-accept',
  async play({ click, text }) {
    const badge = async (id, label) => {
      const value = await text(`stat-${id}`);
      assert.match(value, new RegExp(`^${label} [0-9]+$`));
      return Number(value.slice(label.length + 1));
    };
    const stats = async () => ({ gold: await badge('gold', 'Gold'), hull: await badge('hull', 'Hull') });
    await click('btn-open-merchant');
    await click('btn-harvest');
    await click('btn-scout');
    const preview = await text('event-preview');
    const before = await stats();
    await click('btn-event-accept');
    const after = await stats();
    return { preview, before, after, goldDelta: after.gold - before.gold };
  },
  verify({ preview, before, after, goldDelta }) {
    assert.equal(preview, '遇险商队：接受后 +18 金币，船体 -4');
    assert.equal(before.hull, 7);
    assert.equal(after.hull, 3);
    assert.equal(after.gold, before.gold + 18);
    assert.equal(goldDelta, 18);
    return true;
  },
};
