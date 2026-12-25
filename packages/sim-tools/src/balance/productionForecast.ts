/** Offline design forecast. A game's own rules and player data need separate validation. */
export interface ProductionPlan {
  readonly horizonSec: number;
  readonly startingCash: number;
  readonly supplyPerSec: number;
  readonly haulPerSec: number;
  readonly processPerSec: number;
  readonly price: number;
  readonly prestige?: {
    readonly atLevel: number;
    readonly maxResets: number;
    readonly bonusPercent: number;
  };
}

interface Row {
  readonly level: number;
  readonly values: Readonly<Record<string, number>>;
}

interface Tier extends Row {
  readonly values: Row['values'] & {
    readonly cost: number;
    readonly haulPerSec: number;
    readonly processPerSec: number;
  };
}

type Stage = 'supply' | 'haul' | 'process';

interface Sample {
  readonly timeSec: number;
  readonly level: number;
  readonly resets: number;
  readonly cash: number;
  /** Cumulative units sold across all runs. */
  readonly output: number;
  readonly upstreamQueue: number;
  readonly processQueue: number;
  readonly unitPrice: number;
  readonly haulPerSec: number;
  readonly processPerSec: number;
  /** Sustainable output once any temporary backlog has drained. */
  readonly throughputPerSec: number;
  readonly limitingStages: readonly Stage[];
  /** One second with current queues, assuming no further instantaneous actions. */
  readonly nextOutput: number;
  readonly nextLimitingStages: readonly Stage[];
}

interface ProductionEvent {
  readonly kind: 'purchase' | 'reset';
  readonly timeSec: number;
  readonly waitSec: number;
  readonly before: Sample;
  readonly after: Sample;
}

export interface ProductionForecast {
  readonly events: readonly ProductionEvent[];
  readonly terminal: Sample;
  readonly ledger: {
    readonly supplied: number;
    readonly hauled: number;
    readonly income: number;
    readonly spent: number;
    readonly resetCashRemoved: number;
    readonly resetCashGranted: number;
    readonly upstreamDiscarded: number;
    readonly processDiscarded: number;
  };
  /** Includes the observed portion of an unfinished wait, excludes idle time after completion. */
  readonly longestWaitSec: number;
  readonly pending: {
    readonly level: number;
    readonly cost: number;
    readonly waitSec: number;
    readonly reason: 'horizon' | 'unreachable';
  } | null;
  readonly firstClearSec: number | null;
  readonly clearCount: number;
  /** Levels never purchased, even if prestige has since reset the current level. */
  readonly remainingLevels: number;
  /** First purchase changing sustainable output, including zero-time purchases. */
  readonly firstThroughputChangeSec: number | null;
}

const MAX_EVENTS = 100_000;

function record(value: unknown, path: string, keys?: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)
    || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new TypeError(`${path} must be a JSON object`);
  }
  if (keys) {
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) throw new TypeError(`${path}.${key} is unknown, expected ${keys.join(', ')}`);
    }
  }
  return value as Record<string, unknown>;
}

function integer(value: unknown, path: string, min = 0): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) {
    throw new RangeError(`${path} must be a safe integer >= ${min}`);
  }
  return value;
}

function parsePlan(input: unknown, levels: number): ProductionPlan {
  const plan = record(input, 'plan', [
    'horizonSec', 'startingCash', 'supplyPerSec', 'haulPerSec', 'processPerSec', 'price', 'prestige',
  ]);
  let prestige: ProductionPlan['prestige'];
  if (plan.prestige !== undefined) {
    const spec = record(plan.prestige, 'plan.prestige', ['atLevel', 'maxResets', 'bonusPercent']);
    const atLevel = integer(spec.atLevel, 'plan.prestige.atLevel', 1);
    const maxResets = integer(spec.maxResets, 'plan.prestige.maxResets');
    if (atLevel > levels) throw new RangeError(`plan.prestige.atLevel exceeds the ${levels} rows`);
    // Each reset adds one truncated run and the reset event, even if it all happens at t=0.
    if (maxResets > Math.floor((MAX_EVENTS - levels) / (atLevel + 1))) {
      throw new RangeError(`plan.prestige.maxResets would exceed the ${MAX_EVENTS} event limit`);
    }
    prestige = { atLevel, maxResets, bonusPercent: integer(spec.bonusPercent, 'plan.prestige.bonusPercent') };
  }
  return {
    horizonSec: integer(plan.horizonSec, 'plan.horizonSec'),
    startingCash: integer(plan.startingCash, 'plan.startingCash'),
    supplyPerSec: integer(plan.supplyPerSec, 'plan.supplyPerSec'),
    haulPerSec: integer(plan.haulPerSec, 'plan.haulPerSec'),
    processPerSec: integer(plan.processPerSec, 'plan.processPerSec'),
    price: integer(plan.price, 'plan.price'),
    prestige,
  };
}

function validateRows(rows: readonly Row[]): asserts rows is readonly Tier[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_EVENTS) {
    throw new RangeError(`rows must be an array of 1 to ${MAX_EVENTS} levels`);
  }
  const keys = ['level', 'values', 'cumulative'];
  for (let i = 0; i < rows.length; i++) {
    const path = `rows[${i}]`;
    const row = record(rows[i], path, keys);
    if (row.level !== i + 1) throw new RangeError(`${path}.level must be ${i + 1}`);
    const values = record(row.values, `${path}.values`);
    integer(values.cost, `${path}.values.cost`, 1);
    integer(values.haulPerSec, `${path}.values.haulPerSec`);
    integer(values.processPerSec, `${path}.values.processPerSec`);
    for (const key of Object.keys(values)) {
      if (!Number.isFinite(values[key])) throw new RangeError(`${path}.values.${key} must be finite`);
    }
  }
}

function safe(value: number | bigint, path: string): number {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount)) throw new RangeError(`${path} exceeds the safe integer range`);
  return amount;
}

function limits(supply: number, haul: number, process: number, output: number): Stage[] {
  const stages: Stage[] = [];
  if (supply === output) stages.push('supply');
  if (haul === output) stages.push('haul');
  if (process === output) stages.push('process');
  return stages;
}

function ticksFor(amount: number, rate: number): number {
  if (amount <= 0) return 0;
  if (rate === 0) return Infinity;
  return Number((BigInt(amount) - 1n) / BigInt(rate) + 1n);
}

function timeToAfford(start: Sample, cost: number, supply: number): number {
  if (start.cash >= cost) return 0;
  if (start.unitPrice === 0) return Infinity;
  // Invert all three cumulative output bounds. Stocks can cover a missing upstream stage.
  const toProcess = ticksFor(cost - start.cash, start.unitPrice);
  const toHaul = Math.max(0, toProcess - start.processQueue);
  return Math.max(
    ticksFor(toProcess, start.processPerSec),
    ticksFor(toHaul, start.haulPerSec),
    ticksFor(toHaul - start.upstreamQueue, supply),
  );
}

/**
 * Supply, haul, process and sell in that order each second. Buy every affordable next
 * tier at t=0 and after each sale, including at the horizon. Capacities replace the
 * previous tier's. Prestige is immediate and floors the additive bonus per unit sold.
 * Work scales with table size and actual actions, independent of elapsed seconds.
 */
export function forecastProduction(rows: readonly Row[], input: unknown): ProductionForecast {
  validateRows(rows);
  const plan = parsePlan(input, rows.length);
  const { supplyPerSec, prestige } = plan;
  const events: ProductionEvent[] = [];
  const ledger = {
    supplied: 0, hauled: 0, income: 0, spent: 0,
    resetCashRemoved: 0, resetCashGranted: 0, upstreamDiscarded: 0, processDiscarded: 0,
  };
  let timeSec = 0, level = 0, resets = 0, output = 0, upstreamQueue = 0, processQueue = 0;
  let cash = plan.startingCash, unitPrice = plan.price;
  let longestWaitSec = 0, highestLevel = 0, clearCount = 0;
  let firstClearSec: number | null = null, firstThroughputChangeSec: number | null = null;

  function sample(): Sample {
    const { haulPerSec, processPerSec } = level === 0 ? plan : rows[level - 1]!.values;
    const throughputPerSec = Math.min(supplyPerSec, haulPerSec, processPerSec);
    const limitingStages = limits(supplyPerSec, haulPerSec, processPerSec, throughputPerSec);
    let nextOutput = throughputPerSec, nextLimitingStages = limitingStages;
    if (upstreamQueue || processQueue) {
      // A bound above the safe range cannot tie or beat the safe processing capacity.
      const supplyBound = supplyPerSec + upstreamQueue + processQueue;
      const haulBound = haulPerSec + processQueue;
      nextOutput = Math.min(supplyBound, haulBound, processPerSec);
      nextLimitingStages = limits(supplyBound, haulBound, processPerSec, nextOutput);
    }
    return {
      timeSec, level, resets, cash, output, upstreamQueue, processQueue, unitPrice,
      haulPerSec, processPerSec, throughputPerSec, limitingStages, nextOutput, nextLimitingStages,
    };
  }

  function advance(start: Sample, seconds: number): Sample {
    if (!seconds) return start;
    // With constant arrivals, each stage's per-second output is non-increasing. Over d
    // seconds its total is min(capacity*d, opening stock + upstream deliveries).
    const duration = BigInt(seconds);
    const supplied = BigInt(supplyPerSec) * duration;
    const available = supplied + BigInt(upstreamQueue);
    const haulCapacity = BigInt(start.haulPerSec) * duration;
    const hauled = haulCapacity < available ? haulCapacity : available;
    const ready = hauled + BigInt(processQueue);
    const processCapacity = BigInt(start.processPerSec) * duration;
    const sold = processCapacity < ready ? processCapacity : ready;
    const income = sold * BigInt(unitPrice);
    ledger.supplied = safe(BigInt(ledger.supplied) + supplied, 'ledger.supplied');
    ledger.hauled = safe(BigInt(ledger.hauled) + hauled, 'ledger.hauled');
    ledger.income = safe(BigInt(ledger.income) + income, 'ledger.income');
    cash = safe(BigInt(cash) + income, 'cash');
    // Each of these is bounded by cumulative supply.
    upstreamQueue = Number(available - hauled);
    processQueue = Number(ready - sold);
    output += Number(sold);
    timeSec += seconds;
    return sample();
  }

  let start = sample();
  for (;;) {
    const tier = rows[level];
    const required = tier ? timeToAfford(start, tier.values.cost, supplyPerSec) : Infinity;
    const remaining = plan.horizonSec - timeSec;
    const waitSec = Math.min(remaining, required);
    const before = advance(start, waitSec);
    if (tier) longestWaitSec = Math.max(longestWaitSec, waitSec);
    if (!tier || required > remaining) {
      return {
        events, terminal: before, ledger, longestWaitSec, firstClearSec, clearCount,
        remainingLevels: rows.length - highestLevel, firstThroughputChangeSec,
        pending: tier ? {
          level: tier.level, cost: tier.values.cost, waitSec,
          reason: required === Infinity ? 'unreachable' : 'horizon',
        } : null,
      };
    }

    cash -= tier.values.cost;
    ledger.spent = safe(ledger.spent + tier.values.cost, 'ledger.spent');
    level = tier.level;
    highestLevel = Math.max(highestLevel, level);
    const after = sample();
    events.push({ kind: 'purchase', timeSec, waitSec, before, after });
    if (before.throughputPerSec !== after.throughputPerSec) firstThroughputChangeSec ??= timeSec;
    if (level === rows.length) {
      firstClearSec ??= timeSec;
      clearCount++;
    }
    start = after;
    if (prestige && level === prestige.atLevel && resets < prestige.maxResets) {
      ledger.resetCashRemoved = safe(ledger.resetCashRemoved + cash, 'ledger.resetCashRemoved');
      ledger.resetCashGranted = safe(ledger.resetCashGranted + plan.startingCash, 'ledger.resetCashGranted');
      ledger.upstreamDiscarded += upstreamQueue;
      ledger.processDiscarded += processQueue;
      level = upstreamQueue = processQueue = 0;
      cash = plan.startingCash;
      resets++;
      const percent = 100n + BigInt(resets) * BigInt(prestige.bonusPercent);
      unitPrice = safe(BigInt(plan.price) * percent / 100n, 'unitPrice after plan.prestige.bonusPercent');
      start = sample();
      events.push({ kind: 'reset', timeSec, waitSec: 0, before: after, after: start });
    }
  }
}
