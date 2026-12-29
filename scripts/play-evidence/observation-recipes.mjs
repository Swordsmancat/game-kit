// Trusted, code-reviewed routes. The game supplies observations, never expectations.
const merchant = 'btn-open-merchant';
const compass = 'btn-buy-relic-compass';
const flask = 'btn-buy-ember-flask';
const outpost = {
  id: 'outpost-compass', game: 'p1-2d-outpost',
  samples: [
    { name: 'opening', at: 0, click: merchant, clickAt: 500 },
    { name: 'shop', at: 750, click: compass, clickAt: 1250, region: compass, motionRegion: compass },
    { name: 'purchase', at: 1400, region: 'stat-gold', motionRegion: 'playback-toast' },
    { name: 'playing', at: 1850, region: 'stat-gold' },
    { name: 'finished', at: 2850, region: 'stat-gold', motionRegion: 'playback-toast' },
  ],
  read() {
    const source = document.querySelector('[data-testid="outpost-debug"]');
    if (!source) return null;
    const { phase, gold, bag, score, pendingAnimCount, events } = JSON.parse(source.textContent);
    return { state: { phase, gold, bag, score, pendingAnimCount }, events };
  },
  expect(name, side) {
    const cost = side === 'before' ? 15 : 12;
    const opening = name === 'opening', bought = !opening && name !== 'shop';
    const gold = opening ? 20 : bought ? 40 - cost : 40;
    const pending = bought && name !== 'finished';
    const itemId = 'relic-compass';
    return {
      state: { phase: opening ? 'opening' : 'playing', gold, bag: bought ? [itemId] : [],
        score: bought ? 40 : 0, pendingAnimCount: Number(pending) },
      events: opening ? [] : bought ? [{ kind: 'item_bagged', itemId, cost, bagCount: 1 }] :
        [{ kind: 'opening_selected', doctrine: 'merchant' }],
      enabled: opening ? { [merchant]: true } : { [compass]: !bought, [flask]: bought },
      feedback: {
        'stat-gold': `Gold ${gold}`, 'stat-bag': bought ? 'Bag (1): relic-compass' : 'Bag (0): -',
        ...(!opening && { [compass]: `遗物罗盘 (${cost}g)${bought ? ' [SOLD]' : ''}`, [flask]: '余烬烧瓶 (20g)' }),
        ...(bought && { 'playback-toast': pending ? 'Animating bag: relic-compass (pending=1)' : 'Finished item_bagged (pending=0)' }),
      },
    };
  },
};

const beacon = {
  id: 'beacon-attack', game: 'beacon-run',
  samples: [
    { name: 'ready', at: 0, click: 'lane-1', clickAt: 500, region: 'attack' },
    { name: 'impact', at: 620, region: 'feedback', motionRegion: 'lane-1' },
    { name: 'response', at: 900, region: 'feedback', motionRegion: 'lane-1' },
    { name: 'settled', at: 1450, region: 'attack' },
  ],
  read() {
    const snapshot = window.beaconSnapshot?.();
    if (!snapshot) return null;
    const { phase, turn, weapon, attack, enemies, hull, events } = snapshot;
    return { state: { phase, turn, weapon, attack, hull, enemies }, events };
  },
  expect(name, side) {
    const attack = side === 'before' ? 100 : 110;
    const fired = name !== 'ready';
    return {
      state: { phase: 'playing', turn: Number(fired), weapon: 'tide', attack, hull: 3,
        enemies: [{ id: 'first', enemy: 'skiff', lane: 1, hp: fired ? 180 - attack : 180, distance: fired ? 3 : 4 }] },
      events: fired ? [{ kind: 'hit', id: 'first', lane: 1, distance: 4, damage: attack }] : [],
      enabled: { 'lane-1': true },
      feedback: { attack: String(attack), ...(fired && { feedback: `潮矛 · 命中 ${attack}` }) },
    };
  },
};

export const recipes = Object.freeze({ [outpost.id]: outpost, [beacon.id]: beacon });
