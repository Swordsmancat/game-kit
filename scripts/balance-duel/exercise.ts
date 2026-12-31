import { Rng } from '@game-kit/core';
import { drawFromBag, rollPrd, rollWithPity } from '@game-kit/plugin-fairness/pure';
import { analyzeDuel, type DuelState, type DuelWindow } from '@game-kit/sim-tools';

export interface Exercise {
  hp: number;
  counterTick: number;
  sameTick: DuelWindow['sameTick'];
  first: number;
  gap: number;
  hits: number;
  fixed: number;
  low: number;
  high: number;
  comboPercent: number;
  interrupt: boolean;
  mode: 'independent' | 'prd' | 'pity' | 'bag';
  percent: number;
  misses: number;
  soft: number;
  cap: number;
  bag: 'both' | 'high' | 'low';
}

export const opening: Exercise = {
  hp: 10, counterTick: 5, sameTick: 'counter-first', first: 2, gap: 4, hits: 3,
  fixed: 10, low: 5, high: 15, comboPercent: 100, interrupt: false,
  mode: 'independent', percent: 50, misses: 0, soft: 2, cap: 4, bag: 'both',
};

// Enumerate the two ends of a single U32 draw through the same transitions as a seeded run.
class Endpoint extends Rng {
  constructor(private readonly value: number) { super(0); }
  override nextU32(): number { return this.value; }
}
const first = new Endpoint(0), last = new Endpoint(0xffff_ffff);
const pool = [false, true];

function roll(c: Exercise, memory: DuelState['memory'], rng: Rng) {
  const p = c.percent / 100;
  switch (c.mode) {
    case 'independent': return { high: rng.nextU32() / 0x1_0000_0000 < p, chance: p, memory };
    case 'bag': {
      const remaining = memory === 'both' ? pool : [memory === 'high'];
      const { item, next } = drawFromBag({ pool, remaining }, rng);
      return { high: item, memory: next.remaining.length === 2 ? 'both' : next.remaining[0] ? 'high' : 'low',
        chance: remaining.length === 2 ? 0.5 : Number(remaining[0]) };
    }
    case 'prd': {
      const r = rollPrd({ misses: Number(memory) }, p, rng);
      return { high: r.hit, chance: r.effectiveChance, memory: r.next.misses };
    }
    case 'pity': {
      const r = rollWithPity({ streak: Number(memory) }, p, c.soft, c.cap, rng);
      return { high: r.hit, chance: r.effectiveChance, memory: r.next.streak };
    }
  }
}

/** Renewal rate for the teaching example, with a fresh counter after each proc. */
function longRun(c: Exercise) {
  if (c.mode === 'bag') return 0.5;
  if (c.mode !== 'pity') return c.percent / 100;
  let waiting = 0, survival = 1;
  for (let i = 0; i < c.cap && survival > 0; i++) {
    waiting += survival;
    survival *= 1 - roll(c, i, first).chance;
  }
  return 1 / waiting;
}

export function createExercise(c: Exercise) {
  if (c.low >= c.high) throw new RangeError('高伤需要高于低伤。');
  if (c.mode === 'pity' && c.soft >= c.cap) throw new RangeError('起步段要短于必出所需的抽数。');
  if (c.mode === 'pity' && c.misses >= c.cap) throw new RangeError('保证抽后会清零，连空次数应小于必出抽数。');
  if ((c.mode === 'prd' || c.mode === 'pity') && c.misses && roll(c, c.misses - 1, first).chance === 1) {
    throw new RangeError('此前已保证触发，请减少连空次数。');
  }
  const memory = c.mode === 'bag' ? c.bag : c.mode === 'independent' ? 0 : c.misses;
  const plan: DuelWindow = { hp: c.hp, counterTick: c.counterTick, sameTick: c.sameTick, memory,
    hitTicks: Array.from({ length: c.hits }, (_, i) => c.first + i * c.gap) };
  const chance = roll(c, memory, first).chance;
  const damage = (base: number, index: number) => index === 0 ? base : Math.floor(base * c.comboPercent / 100);
  function draw(state: DuelState, index: number, rng: Rng) {
    const result = roll(c, state.memory, rng);
    return { damage: damage(result.high ? c.high : c.low, index), memory: result.memory,
      interrupt: c.interrupt && result.high, high: result.high, chance: result.chance };
  }
  const fixed = analyzeDuel(plan, (_, i) => [{ damage: damage(c.fixed, i), probability: 1 }]);
  const variable = analyzeDuel(plan, (state, i) => {
    const a = draw(state, i, first);
    const b = draw(state, i, last);
    if (a.high === b.high) return [{ ...a, probability: 1 }];
    return [a, b].map(r => ({ ...r, probability: r.high ? r.chance : 1 - r.chance }));
  });
  if (fixed.kind === 'limit' || variable.kind === 'limit') throw new RangeError('分支超出预算，请减少打击次数。');
  return { fixed, variable, plan, draw, chance, longRun: longRun(c), mean: c.low + (c.high - c.low) * chance };
}
