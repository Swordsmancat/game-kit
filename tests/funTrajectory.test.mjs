import { expect, it } from 'vitest';
import { analyzeStockFlow } from '../scripts/play-evidence/fun-trajectory.mjs';

const life = (id, generation = 0) => ({ id, generation });
const enter = (tick, entityLife, born = true) => ({ tick, entityLife, kind: 'enter', born });
const exit = (tick, entityLife) => ({ tick, entityLife, kind: 'exit' });
const base = { scope: 'east', unit: 'entityLife', initial: [life('guard')], events: [], endTick: 30 };

it('settles a whole tick before reading stock and keeps new lives separate from births', () => {
  const events = [enter(0, life('runner')), exit(0, life('guard')), enter(1, life('guard', 1), false),
    exit(2, life('guard', 1)), exit(2, life('runner')), enter(2, life('runner', 1))];
  const result = analyzeStockFlow({ ...base, events, samples: [{ tick: 0, stock: 1 }, { tick: 1, stock: 2 }, { tick: 30, stock: 1 }] });
  expect(result).toMatchObject({ status: 'observed', crossCheck: 'matched', initial: 1, end: 1, peak: 2, peakTick: 1,
    entered: 3, exited: 3, net: 0, born: 2, firstFullTick: null, samples: [
      { tick: 0, stock: 1, born: 1 }, { tick: 1, stock: 2, born: 1 }, { tick: 30, stock: 1, born: 2 },
    ] });
});

it('shows replenishment between equal stocks without claiming a missing snapshot was checked', () => {
  const initial = Array.from({ length: 5 }, (_, i) => life(`original-${i}`));
  const first = Array.from({ length: 123 }, (_, i) => enter(60, life(`first-${i}`)));
  const losses = first.slice(0, 100).map(row => exit(90, row.entityLife));
  const replacements = Array.from({ length: 100 }, (_, i) => enter(260, life(`second-${i}`)));
  const report = analyzeStockFlow({ ...base, initial, endTick: 283, events: [...first, ...losses, ...replacements],
    capacities: [{ tick: 0, capacity: 128 }], samples: [{ tick: 60, stock: 128, frontier: 5 }, { tick: 90 }, { tick: 260, frontier: 12 }] });
  expect(report).toMatchObject({ status: 'observed', crossCheck: 'partial', peak: 128, firstFullTick: 60,
    end: 128, born: 223, exited: 100, net: 123, samples: [
      { stock: 128, checked: true, born: 123, frontier: 5 }, { stock: 28, checked: false },
      { stock: 128, checked: false, born: 223, frontier: 12 },
    ] });
});

it('splits only on real capacity changes and excludes intra-tick peaks from the first full tick', () => {
  const events = [enter(2, life('b')), exit(2, life('b')), enter(9, life('c')), { tick: 10, kind: 'enter', entityLife: life('d') }];
  const capacities = [{ tick: 0, capacity: 2 }, { tick: 5, capacity: 2 }, { tick: 10, capacity: 4 }];
  expect(analyzeStockFlow({ ...base, events, capacities })).toMatchObject({ status: 'observed', crossCheck: 'missing',
    firstFullTick: 9, peak: 3, peakTick: 10, entered: 3, exited: 1, born: null, end: 3, segments: [
      { fromTick: 0, toTick: 9, capacity: 2, firstFullTick: 9, peak: 2, born: 2, end: 2, net: 1 },
      { fromTick: 10, toTick: 30, capacity: 4, firstFullTick: null, peak: 3, born: null, end: 3, net: 1 },
    ] });
});

it('keeps a zero stock distinct from missing generation, horizon or ledger evidence', () => {
  expect(analyzeStockFlow({ ...base, events: [exit(0, life('guard'))], endTick: 0 })).toMatchObject({ status: 'observed', end: 0, peak: 0 });
  for (const changes of [{ initial: undefined }, { initial: [{ id: 'guard' }] }, { events: undefined }, { endTick: undefined },
    { events: [enter(1, { id: 'x' })] }, { events: [exit(1, 'guard')] }]) {
    expect(analyzeStockFlow({ ...base, ...changes })).toMatchObject({ status: 'uncovered', end: null });
  }
});

it('rejects stale generations, unsettled lives, reordered records and inconsistent independent stock', () => {
  const old = life('guard');
  for (const changes of [{ initial: [old, old] }, { events: [enter(1, old)] }, { events: [enter(0, life('guard', 1))] },
    { events: [exit(0, old), enter(1, old)] }, { events: [exit(0, old), exit(0, old)] },
    { events: [exit(0, old), enter(0, life('guard', 1), false), exit(2, old)] },
    { events: [enter(4, life('other')), exit(3, old)] }, { events: [exit(31, old)] }, { events: [{ ...exit(1, old), scope: 'west' }] },
    { samples: [{ tick: 1, stock: 0 }] }, { samples: [{ tick: 2 }, { tick: 1 }] }, { samples: [{ tick: 1 }, { tick: 1 }] },
    { capacities: [{ tick: 8, capacity: 2 }, { tick: 5, capacity: 4 }] }, { unit: 'body' },
    { events: [{ ...exit(1, old), unit: 'gold' }] }, { events: [{ kind: 'enter', entityLife: life('other') }] }]) {
    expect(analyzeStockFlow({ ...base, ...changes })).toMatchObject({ status: 'incomparable', end: null });
  }
});

it('checks each request independently and never labels unexplained differences as capacity losses', () => {
  const first = { tick: 1, id: 'a', requested: 7, realized: 2, blockedByReason: { capacity: 3, terrain: 1 }, pending: 1 };
  const other = { tick: 1, id: 'b', requested: 5, realized: 4, pending: 1 };
  expect(analyzeStockFlow({ ...base, requests: [first, other] }).requests).toMatchObject({ status: 'observed',
    requested: 12, realized: 6, blockedByReason: { capacity: 3, terrain: 1 }, pending: 2, unexplained: 0 });
  const gap = { ...other, realized: 1 };
  expect(analyzeStockFlow({ ...base, requests: [first, gap] }).requests).toMatchObject({ status: 'uncovered',
    blockedByReason: { capacity: 3, terrain: 1 }, unexplained: 3 });
  for (const requests of [[first, first], [{ ...first, realized: 5 }, gap], [{ ...other, pending: -1 }]]) {
    expect(analyzeStockFlow({ ...base, requests })).toMatchObject({ status: 'observed', end: 1, requests: { status: 'incomparable' } });
  }
});

it('preserves scoped non-damage effects and reconciles resource units on their own evidence', () => {
  const gold = { unit: 'gold', initial: 5, events: [{ tick: 1, delta: -3 }, { tick: 1, delta: 4 }], samples: [{ tick: 1, stock: 6 }] };
  const effects = [{ tick: 0, kind: 'shield', target: 'archer' }, { tick: 1, kind: 'cross', value: 2, unit: 'squads' }];
  const result = analyzeStockFlow({ ...base, endTick: undefined, samples: [{ tick: 1, stock: 1 }], effects,
    resources: [gold, { ...gold, unit: 'iron', samples: [{ tick: 1, stock: 5 }] },
      { ...gold, unit: 'silver', initial: 2, samples: [{ tick: 1, stock: 3 }] }] });
  expect(result).toMatchObject({ status: 'observed', endTick: 1, end: 1, effects: { status: 'observed', records: effects }, resources: [
    { status: 'observed', unit: 'gold', credited: 4, debited: 3, end: 6 },
    { status: 'incomparable', unit: 'iron' }, { status: 'incomparable', unit: 'silver' },
  ] });
  expect(analyzeStockFlow({ ...base, effects: effects.toReversed() }).effects.status).toBe('incomparable');
});
