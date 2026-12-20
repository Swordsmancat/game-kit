/** Search shares episode results with audit, but never enters the typical-play reference group. */
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type { ParameterValue } from '@game-kit/plugin-tuning/pure';
import {
  analyzeAgency, analyzeChallenge, blindToHidden, createLookaheadRedTeamPolicy, createRolloutSearchPolicy,
  runEpisode, type BalanceMetricSpec, type BalancePolicy, type BalanceRunOptions, type EpisodeResult,
} from '@game-kit/sim-tools';

type Action = { readonly kind: string };
type Policy = BalancePolicy<unknown, Action>;
type Run = EpisodeResult<unknown, Action>;
type Runs = BalanceRunOptions<unknown, Action>;
const SEARCH_POLICY_ID = 'audit-search';
const ROLLOUT_ID = 'audit-rollout';
const RANDOM_ID = 'audit-random';
const LOOKAHEAD = { depth: 2, maxBranchSamples: 8, maxEvalsPerDecision: 48 } as const;
const ROLLOUT = { samples: 4, maxActions: 6 } as const;

export function reservedPolicy(id: string): boolean {
  return id === SEARCH_POLICY_ID || id === ROLLOUT_ID || id === RANDOM_ID;
}

/** Games can expose a simulator without supplying their own skill ladder. */
export function uniformPlayer(adapter: GameAdapter, params: Readonly<Record<string, ParameterValue>>): Policy {
  return {
    id: RANDOM_ID,
    decideAction(state, _step, rng) {
      const legal = adapter.listAvailableActions!(state, params).availableActions;
      return legal.length ? rng.pick(legal).action as Action : null;
    },
  };
}

interface ExpertOptions {
  readonly adapter: GameAdapter;
  readonly params: Readonly<Record<string, ParameterValue>>;
  readonly runs: Runs;
  readonly primary: BalanceMetricSpec<unknown>;
  readonly primaryMeans: Readonly<Record<string, number | null>>;
  readonly budget: number;
}

/** Select by completed outcomes, breaking ties by progress (important when nobody wins). */
function bestPlayer(players: readonly Policy[], means: Readonly<Record<string, number>>, sign: number,
  progress: Readonly<Record<string, number | null>>, direction: number): Policy {
  const ranked = (value: number | null | undefined, factor: number) => value == null ? -Infinity : factor * value;
  return players.reduce((best, player) => {
    const a = ranked(means[player.id], sign);
    const b = ranked(means[best.id], sign);
    if (a !== b) return a > b ? player : best;
    return ranked(progress[player.id], direction) >= ranked(progress[best.id], direction) ? player : best;
  });
}

function comparePlayer(runs: Runs, base: Policy, player: Policy, extract: (ep: Run) => number | null, sign: number,
  checkpoint: GameAdapter['extractCheckpoint']) {
  const improvedSeeds: number[] = [];
  let baseSum = 0;
  let searchSum = 0;
  let pairedRuns = 0;
  let invalidRuns = 0;
  let completedRuns = 0;
  for (const seed of runs.seeds) {
    const attempt = runEpisode(runs, player, seed);
    if (attempt.outcome === 'invalid') invalidRuns++;
    if (attempt.outcome !== 'completed') continue;
    completedRuns++;
    const reference = runEpisode(runs, base, seed);
    if (reference.outcome !== 'completed') continue;
    const a = extract(attempt);
    const b = extract(reference);
    if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) continue;
    pairedRuns++;
    searchSum += a;
    baseSum += b;
    if (sign * (a - b) > 0) {
      improvedSeeds.push(seed);
    }
  }
  const baseMean = pairedRuns ? baseSum / pairedRuns : null;
  const searchMean = pairedRuns ? searchSum / pairedRuns : null;
  const counterexamples = sign * (searchSum - baseSum) > Math.abs(baseSum) * 0.25 ? improvedSeeds.map((seed) => {
    const run = runEpisode(runs, player, seed);
    return { seed, actions: run.inputs, checkpoint: checkpoint(run.state) };
  }) : [];
  return { policy: player.id, pairedRuns, completedRuns, invalidRuns, searchMean, baseMean, improvedSeeds, counterexamples };
}

export function auditExpert({ adapter, params, runs, primary, primaryMeans, budget }: ExpertOptions) {
  const { isTerminal, isWin, listAvailableActions, resampleHidden } = adapter;
  const listActions = listAvailableActions
    ? (state: unknown) => listAvailableActions(state, params).availableActions.map((entry) => entry.action as Action)
    : undefined;
  const direction = primary.higherIsBetter === false ? -1 : 1;
  const sign = isWin ? 1 : direction;
  const typicalPolicies = runs.policies.map((policy) => policy.id);
  const outcome = isWin ? 'win' : primary.id;
  const extractOutcome = (ep: Run) => isWin ? Number(isWin(ep.state)) : primary.extract(ep.state, ep.stepsExecuted, ep.history);
  const agencyOf = (options: Runs) => analyzeAgency({ ...options, typicalPolicies, outcome, higherIsBetter: sign > 0, extractOutcome });
  const challengeOf = (options: Runs) => isWin ? analyzeChallenge({ ...options, typicalPolicies, isWin }) : null;
  const base = bestPlayer(runs.policies, agencyOf(runs).policyMeans, sign, primaryMeans, direction);
  const missingHooks = [!resampleHidden && 'resampleHidden', !listActions && 'listAvailableActions', !isTerminal && 'isTerminal'].filter(Boolean);
  const players: Policy[] = [];
  const expert = { ...runs, policies: [...runs.policies] };
  if (resampleHidden && listActions && isTerminal && budget > 0) {
    const applyAction = (state: unknown, action: Action) => adapter.applyAction(state, action, params).state;
    // Each decision starts from a fresh plausible world. No authored action or score enters this policy.
    const independent = blindToHidden(createLookaheadRedTeamPolicy<unknown, Action>({
      id: SEARCH_POLICY_ID, ...LOOKAHEAD, listLegalActions: listActions, applyAction, isTerminal,
      evaluateState(state, step) {
        if (isWin && isTerminal(state)) return isWin(state) ? Number.MAX_VALUE : -Number.MAX_VALUE;
        const score = primary.extract(state, step, [state]);
        return score === null || !Number.isFinite(score) ? 0 : direction * score;
      },
    }), resampleHidden);
    players.push(independent);
    expert.policies.push(independent);
    // A shallow search can miss delayed rewards. Challenge a provisional low-win warning with
    // full playouts before reporting it. This also avoids nesting expensive bots on every run.
    const preliminary = challengeOf(expert);
    if (isWin && (preliminary?.classification === 'hopeless' || preliminary?.classification === 'uncovered')) {
      const rollout = createRolloutSearchPolicy<unknown, Action>({
        id: ROLLOUT_ID, ...ROLLOUT, maxRolloutStepsPerRun: budget, stepLimit: runs.maxStepsPerRun,
        listActions, applyAction, isTerminal, resampleHidden,
        basePolicy: adapter.policies.find((p) => p.id === base.id) ?? base,
        evaluate: (state) => Number(isWin(state)),
      });
      players.push(rollout);
      expert.policies.push(rollout);
    }
  }
  const agency = agencyOf(expert);
  const challenge = challengeOf(expert);
  const comparisons = players.map((p) => comparePlayer(runs, base, p, extractOutcome, sign, adapter.extractCheckpoint));
  const invalidRuns = comparisons.reduce((count, comparison) => count + comparison.invalidRuns, 0);
  const winner = players.length ? bestPlayer(players, agency.policyMeans, sign, {}, direction) : null;
  const comparison = comparisons.find((entry) => entry.policy === winner?.id);
  const expertPolicy = bestPlayer(expert.policies, agency.policyMeans, sign, primaryMeans, direction).id;
  const status = invalidRuns ? 'fail' : comparison?.pairedRuns ? 'pass' : 'uncovered';
  const summary = invalidRuns ? `Search produced ${invalidRuns} invalid runs.`
    : !budget ? 'Search disabled by searchBudget=0.'
    : missingHooks.length ? `Search requires ${missingHooks.join(', ')}.`
    : !comparison?.pairedRuns ? 'No matched completed runs with valid outcomes.'
    : `${comparison.policy} improved on ${base.id} in ${comparison.improvedSeeds.length}/${comparison.pairedRuns} matched completed runs.`;
  const expertPlay = {
    status, summary, missingHooks, outcome, basePolicy: base.id, lookahead: LOOKAHEAD,
    ...(players.length > 1 ? { rollout: { ...ROLLOUT, rolloutStepsPerRun: budget } } : {}),
    policy: comparison?.policy ?? null,
    pairedRuns: comparison?.pairedRuns ?? 0,
    searchMean: comparison?.searchMean ?? null,
    baseMean: comparison?.baseMean ?? null,
    improvedSeeds: comparison?.improvedSeeds ?? [],
    comparisons,
  } as const;
  return { expert, expertPolicy, expertPlay, listActions, agency, challenge, invalidRuns };
}
