import { Rng } from '@game-kit/core';
import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary } from './types';

/** One pending counter. Resolve consecutive contacts in input order, stopping at the deadline. */
export interface DuelWindow {
  readonly hp: number;
  readonly hitTicks: readonly number[];
  readonly counterTick: number;
  readonly sameTick: 'attack-first' | 'counter-first';
  /** Complete state needed by later rolls, e.g. misses or a canonical key for a bag. */
  readonly memory?: number | string;
}

export interface DuelState {
  readonly hp: number;
  readonly memory: number | string;
  /** The pending counter is cancelled for the rest of this window. */
  readonly interrupted: boolean;
}

export interface DuelOutcome {
  /** Final integer damage for this contact, after the game's modifiers and rounding. */
  readonly damage: number;
  /** Omit to retain memory. Zero is an explicit reset. */
  readonly memory?: number | string;
  readonly interrupt?: boolean;
}

export interface DuelBranch extends DuelOutcome {
  readonly probability: number;
}

export interface DuelReport {
  readonly kind: 'exact';
  /** One row per eligible hit. Probabilities are unconditional, including earlier deaths. */
  readonly hits: readonly {
    readonly tick: number;
    readonly firstKill: number;
    readonly alive: number;
  }[];
  /** Total rolled damage up to and including the first lethal hit. Includes overkill. */
  readonly damage: readonly { readonly damage: number; readonly probability: number }[];
  readonly kill: number;
  readonly alive: number;
  readonly interruptedAlive: number;
  readonly counter: number;
  readonly meanKillTick: number | null;
}

function requireInteger(value: number, min: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < min) throw new RangeError(`${label} must be an integer >= ${min}`);
}

function checkMemory(memory: number | string): void {
  if (typeof memory !== 'string' && !Number.isSafeInteger(memory)) throw new TypeError('Expected an integer or string memory key');
}

function eligibleHits(plan: DuelWindow): number {
  requireInteger(plan.hp, 1, 'hp');
  requireInteger(plan.counterTick, 0, 'counterTick');
  if (plan.memory !== undefined) checkMemory(plan.memory);
  if (plan.sameTick !== 'attack-first' && plan.sameTick !== 'counter-first') throw new TypeError('Specify sameTick order');
  if (plan.hitTicks.length > 512) throw new RangeError('At most 512 hit ticks');
  let count = 0, previous = 0;
  for (const tick of plan.hitTicks) {
    requireInteger(tick, previous, 'Ordered hit tick');
    if (tick < plan.counterTick || (tick === plan.counterTick && plan.sameTick === 'attack-first')) count++;
    previous = tick;
  }
  return count;
}

function initial(plan: DuelWindow): DuelState {
  return { hp: plan.hp, memory: plan.memory ?? 0, interrupted: false };
}

function resolve(state: DuelState, outcome: DuelOutcome): DuelState {
  requireInteger(outcome.damage, 0, 'Resolved damage');
  if (outcome.memory !== undefined) checkMemory(outcome.memory);
  if (outcome.interrupt !== undefined && typeof outcome.interrupt !== 'boolean') throw new TypeError('Expected boolean interrupt');
  return { hp: state.hp - outcome.damage, memory: outcome.memory ?? state.memory,
    interrupted: state.interrupted || outcome.interrupt === true };
}

function checkMass(mass: number, additions: number): void {
  // Summing a large, valid uniform law can accumulate more than 1e-12 error.
  const tolerance = Math.max(1e-12, additions * Number.EPSILON);
  if (Math.abs(mass - 1) > tolerance) throw new RangeError(`Probability mass must sum to 1, got ${mass}`);
}

/** A constant distribution for independent hits or a pure conditional law for each live state.
 * The callback must include all future-relevant history in memory. Never return a partial law.
 * If the transition budget is exceeded, no partial probabilities are reported as exact. */
export function analyzeDuel(plan: DuelWindow,
  branches: readonly DuelBranch[] | ((state: DuelState, hitIndex: number) => readonly DuelBranch[]),
  maxTransitions = 100_000,
): DuelReport | { readonly kind: 'limit'; readonly hitIndex: number; readonly maxTransitions: number } {
  const count = eligibleHits(plan);
  requireInteger(maxTransitions, 1, 'maxTransitions');
  if (maxTransitions > 1_000_000) throw new RangeError('At most 1000000 transitions');
  type Node = { state: DuelState; mass: number };
  let live = new Map<string, Node>([['initial', { state: initial(plan), mass: 1 }]]);
  const damage = new Map<number, number>();
  const record = (state: DuelState, mass: number) => {
    const total = plan.hp - state.hp;
    requireInteger(total, 0, 'Total damage');
    damage.set(total, (damage.get(total) ?? 0) + mass);
  };
  const hits = [];
  let remaining = maxTransitions, kill = 0, weightedTick = 0;
  for (let i = 0; i < count; i++) {
    const tick = plan.hitTicks[i]!;
    const next = new Map<string, Node>();
    let firstKill = 0, alive = 0;
    for (const { state, mass } of live.values()) {
      const law = typeof branches === 'function' ? branches(state, i) : branches;
      remaining -= law.length;
      if (remaining < 0) return { kind: 'limit', hitIndex: i, maxTransitions };
      let sum = 0;
      for (const outcome of law) {
        const p = outcome.probability;
        if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('Expected probability in [0, 1]');
        sum += p;
        if (!p) continue;
        const after = resolve(state, outcome);
        const weight = mass * p;
        if (!weight) throw new RangeError('Probability underflow, shorten the duel window');
        if (after.hp <= 0) {
          record(after, weight);
          firstKill += weight;
        } else {
          alive += weight;
          const key = `${after.hp}:${after.interrupted}:${typeof after.memory}:${after.memory}`;
          const node = next.get(key);
          if (node) node.mass += weight;
          else next.set(key, { state: after, mass: weight });
        }
      }
      checkMass(sum, law.length);
    }
    kill += firstKill;
    weightedTick += tick * firstKill;
    hits.push({ tick, firstKill, alive });
    live = next;
  }
  let interruptedAlive = 0, counter = 0;
  for (const { state, mass } of live.values()) {
    record(state, mass);
    if (state.interrupted) interruptedAlive += mass;
    else counter += mass;
  }
  const alive = counter + interruptedAlive;
  checkMass(kill + alive, maxTransitions - remaining);
  return { kind: 'exact', hits, kill, alive, interruptedAlive, counter, meanKillTick: kill ? weightedTick / kill : null,
    damage: Array.from(damage, ([damage, probability]) => ({ damage, probability })).sort((a, b) => a.damage - b.damage) };
}

interface ChanceEstimate {
  readonly observed: number;
  readonly estimate: number | null;
  readonly lower: number;
  readonly upper: number;
}

export interface DuelSampleReport {
  readonly kind: 'sample' | 'insufficient';
  readonly attempts: number;
  readonly truncated: number;
  readonly kill: ChanceEstimate;
  readonly counter: ChanceEstimate;
  readonly interruptedAlive: number;
  readonly killTicks: BalanceMetricSummary;
}

/** Seeded project rolls. Return null for a truncated trajectory. Marginal 95% Hoeffding
 * bounds assume independent trials and cover both extreme assignments of missing outcomes. */
export function sampleDuel(plan: DuelWindow, seeds: readonly number[], minSamples: number,
  draw: (state: DuelState, hitIndex: number, rng: Rng) => DuelOutcome | null,
): DuelSampleReport {
  const count = eligibleHits(plan);
  requireInteger(minSamples, 1, 'minSamples');
  const attempts = seeds.length;
  if (attempts > 100_000 || count * attempts > 1_000_000) throw new RangeError('Sample budget exceeded');
  const unique = new Set<number>();
  const ticks: number[] = [];
  let truncated = 0, counter = 0, interruptedAlive = 0;
  trials: for (const seed of seeds) {
    requireInteger(seed, 0, 'seed');
    if (seed > 0xffff_ffff || unique.has(seed)) throw new RangeError('Use distinct uint32 seeds');
    unique.add(seed);
    const rng = new Rng(seed);
    let state = initial(plan);
    for (let i = 0; i < count; i++) {
      const outcome = draw(state, i, rng);
      if (outcome === null) {
        truncated++;
        continue trials;
      }
      state = resolve(state, outcome);
      if (state.hp <= 0) {
        ticks.push(plan.hitTicks[i]!);
        continue trials;
      }
    }
    if (state.interrupted) interruptedAlive++;
    else counter++;
  }
  const sufficient = attempts - truncated >= minSamples;
  const radius = attempts ? Math.sqrt(Math.log(40) / (2 * attempts)) : 1;
  const chance = (observed: number): ChanceEstimate => ({ observed,
    estimate: sufficient && !truncated ? observed / attempts : null,
    lower: attempts ? Math.max(0, observed / attempts - radius) : 0,
    upper: attempts ? Math.min(1, (observed + truncated) / attempts + radius) : 1 });
  return { kind: sufficient ? 'sample' : 'insufficient', attempts, truncated,
    kill: chance(ticks.length), counter: chance(counter), interruptedAlive, killTicks: summarizeBalanceValues(ticks) };
}
