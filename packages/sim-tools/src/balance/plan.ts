import type { ArchetypeEnvelopeSpec } from './pacingDiagnostics';
import type {
  BalanceParamValue, ExperimentCandidate, ExperimentConstraint, SearchDimension, SearchObjective,
} from './types';

export interface ExperimentSpec {
  readonly protocolVersion?: number;
  readonly game: string;
  readonly scenario?: string;
  readonly base?: 'default' | Readonly<Record<string, BalanceParamValue>>;
  readonly candidates?: readonly ExperimentCandidate[];
  readonly policies: readonly string[];
  readonly seeds: Readonly<Record<string, readonly number[]>> | readonly number[];
  readonly metrics: readonly string[];
  readonly constraints?: readonly ExperimentConstraint[];
  readonly maxStepsPerRun?: number;
  readonly space?: readonly SearchDimension[];
  readonly objectives?: readonly SearchObjective[];
  readonly budget?: number;
  readonly searchSeed?: number;
  readonly archetypeEnvelopes?: Readonly<Record<string, ArchetypeEnvelopeSpec>>;
}

const experimentKeys = [
  'protocolVersion', 'game', 'scenario', 'base', 'candidates', 'policies', 'seeds', 'metrics',
  'constraints', 'maxStepsPerRun', 'space', 'objectives', 'budget', 'searchSeed', 'archetypeEnvelopes',
];
const operators = ['equals', 'notEquals', 'gte', 'lte', 'gt', 'lt'];
const constraintKeys = ['metric', 'op', 'value', 'policy', 'stat', 'minCoverage', 'minSamples'];

function record(value: unknown, keys?: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === null || prototype === Object.prototype) &&
    (!keys || Object.keys(value).every((key) => keys.includes(key)));
}

function name(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function parameter(value: unknown): value is BalanceParamValue {
  return typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value);
}

function overrides(value: unknown): value is Readonly<Record<string, BalanceParamValue>> {
  return record(value) && Object.entries(value).every(([key, val]) => name(key) && parameter(val));
}

function uniqueList(value: unknown, valid: (item: unknown) => boolean): boolean {
  if (!Array.isArray(value) || !value.length) return false;
  const seen = new Set<unknown>();
  for (const item of value) {
    if (!valid(item) || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

export function isBalanceValueList(value: unknown): value is readonly BalanceParamValue[] {
  return uniqueList(value, parameter);
}

function seed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

function validCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** Shared by plan parsing and direct users of the pure evaluator. */
export function constraintQualifierIssue(c: Partial<Record<keyof ExperimentConstraint, unknown>>): string | null {
  const { policy, stat, minCoverage, minSamples } = c;
  if (policy === undefined && stat === undefined && minCoverage === undefined && minSamples === undefined) return null;
  if (c.metric === 'invalidStateCount') return 'invalidStateCount is a global count and accepts no qualifiers';
  if (policy !== undefined && !name(policy)) return 'Constraint policy must be a non-empty identifier';
  if (stat !== undefined && stat !== 'mean' && stat !== 'p50' && stat !== 'p95') {
    return 'Constraint stat must be mean, p50 or p95';
  }
  if (minCoverage !== undefined && (typeof minCoverage !== 'number' || !Number.isFinite(minCoverage) || minCoverage < 0 || minCoverage > 1)) {
    return 'Constraint minCoverage must be a fraction from 0 to 1';
  }
  if (minSamples !== undefined && !validCount(minSamples)) return 'Constraint minSamples must be a positive safe integer';
  return null;
}

function validateEntries(input: ExperimentSpec): string | null {
  if (input.base !== undefined && input.base !== 'default' && !overrides(input.base)) {
    return 'base must be "default" or a parameter map';
  }
  if (input.candidates !== undefined) {
    if (!Array.isArray(input.candidates)) return 'candidates must be an array';
    const ids = new Set(['base']);
    for (const candidate of input.candidates) {
      if (!record(candidate, ['id', 'overrides']) || !name(candidate.id) || ids.has(candidate.id) || !overrides(candidate.overrides)) {
        return 'Each candidate needs a unique non-base id and an overrides map';
      }
      ids.add(candidate.id);
    }
  }
  if (input.space !== undefined) {
    if (!Array.isArray(input.space) || !input.space.length) return 'space must be a non-empty array';
    const params = new Set<string>();
    for (const dim of input.space) {
      if (!record(dim, ['param', 'values']) || !name(dim.param) || params.has(dim.param) || !isBalanceValueList(dim.values)) {
        return 'Each search dimension needs a unique param and non-empty distinct values';
      }
      params.add(dim.param);
    }
  }
  if (input.objectives !== undefined) {
    if (!Array.isArray(input.objectives)) return 'objectives must be an array';
    const metrics = new Set<string>();
    for (const obj of input.objectives) {
      if (!record(obj, ['metric', 'direction']) || !name(obj.metric) || !input.metrics.includes(obj.metric) ||
          metrics.has(obj.metric) || (obj.direction !== 'min' && obj.direction !== 'max')) {
        return 'Each objective needs a unique experiment metric and min or max direction';
      }
      metrics.add(obj.metric);
    }
  }
  if (input.constraints !== undefined) {
    if (!Array.isArray(input.constraints)) return 'constraints must be an array';
    const seen = new Set<string>();
    for (const c of input.constraints) {
      if (!record(c, constraintKeys) || !name(c.metric) ||
          (c.metric !== 'invalidStateCount' && !input.metrics.includes(c.metric)) ||
          typeof c.op !== 'string' || !operators.includes(c.op) || !Number.isFinite(c.value)) {
        return 'Each constraint needs a known metric, numeric comparison operator and finite value';
      }
      const issue = constraintQualifierIssue(c);
      if (issue) return issue;
      if (typeof c.policy === 'string' && !input.policies.includes(c.policy)) {
        return `Constraint policy "${c.policy}" must be in experiment.policies`;
      }
      const key = JSON.stringify([c.metric, c.op, c.value, c.policy, c.stat ?? 'mean', c.minCoverage ?? 0, c.minSamples ?? 1]);
      if (seen.has(key)) return `Duplicate constraint on "${c.metric}"`;
      seen.add(key);
    }
  }
  if (input.archetypeEnvelopes !== undefined) {
    if (!record(input.archetypeEnvelopes)) return 'archetypeEnvelopes must be an object map';
    for (const [arch, spec] of Object.entries(input.archetypeEnvelopes)) {
      if (!name(arch) || !record(spec, ['tier', 'targetFormedWinRate', 'maxGlobalExpectedWinRate'])) {
        return 'Each archetypeEnvelope needs tier, targetFormedWinRate [min, max], and maxGlobalExpectedWinRate';
      }
      if (spec.tier !== 'baseline' && spec.tier !== 'highroll') {
        return `Invalid archetypeEnvelope tier for "${arch}"`;
      }
      const band = spec.targetFormedWinRate;
      if (!Array.isArray(band) || band.length !== 2 ||
          typeof band[0] !== 'number' || typeof band[1] !== 'number' ||
          !Number.isFinite(band[0]) || !Number.isFinite(band[1]) ||
          band[0] < 0 || band[1] > 1 || band[0] > band[1]) {
        return `Invalid targetFormedWinRate band for "${arch}"`;
      }
      if (typeof spec.maxGlobalExpectedWinRate !== 'number' || !Number.isFinite(spec.maxGlobalExpectedWinRate) ||
          spec.maxGlobalExpectedWinRate < 0 || spec.maxGlobalExpectedWinRate > 1) {
        return `Invalid maxGlobalExpectedWinRate for "${arch}"`;
      }
    }
  }
  return null;
}

type ParsedExperiment =
  | { readonly ok: true; readonly experiment: ExperimentSpec; readonly seeds: readonly number[] }
  | { readonly ok: false; readonly message: string };

/** Validate the entire payload before selecting a split, including any unselected seed lists. */
export function parseBalanceExperiment(
  input: unknown,
  split: unknown = 'tuning',
  protocolVersion = 1,
): ParsedExperiment {
  if (!record(input, experimentKeys) || !name(input.game) || (input.scenario !== undefined && !name(input.scenario))) {
    return { ok: false, message: 'Expected an experiment object with game and optional scenario' };
  }
  if (input.protocolVersion !== undefined && input.protocolVersion !== protocolVersion) {
    return { ok: false, message: `Expected experiment protocolVersion ${protocolVersion}` };
  }
  if (!uniqueList(input.policies, name) || !uniqueList(input.metrics, name)) {
    return { ok: false, message: 'policies and metrics must be non-empty arrays of distinct identifiers' };
  }
  if ((input.maxStepsPerRun !== undefined && !validCount(input.maxStepsPerRun)) ||
      (input.budget !== undefined && !validCount(input.budget)) ||
      (input.searchSeed !== undefined && !seed(input.searchSeed))) {
    return { ok: false, message: 'maxStepsPerRun and budget must be positive safe integers, searchSeed must be uint32' };
  }
  if (!name(split) || (!record(input.seeds) && !Array.isArray(input.seeds))) {
    return { ok: false, message: 'Expected a split name and seed array or named splits' };
  }
  const groups = Array.isArray(input.seeds) ? { tuning: input.seeds } : input.seeds;
  const seen = new Set<number>();
  let seeds: readonly number[] | undefined;
  for (const [key, group] of Object.entries(groups)) {
    if (!name(key) || !Array.isArray(group) || !group.length) {
      return { ok: false, message: 'Each seed split needs a name and a non-empty array' };
    }
    for (const value of group) {
      if (!seed(value)) return { ok: false, message: `Expected uint32 seeds in "${key}"` };
      if (seen.has(value)) return { ok: false, message: `Duplicate or overlapping seed ${value} in "${key}"` };
      seen.add(value);
    }
    if (key === split) seeds = group;
  }
  if (!seeds) return { ok: false, message: `No seeds found for split "${split}"` };
  const experiment = input as unknown as ExperimentSpec;
  const message = validateEntries(experiment);
  return message ? { ok: false, message } : { ok: true, experiment, seeds };
}
