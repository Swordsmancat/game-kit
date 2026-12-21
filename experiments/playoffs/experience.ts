import { createMemoryStorage, mixSeed } from '@game-kit/core';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { buildDefaultValues } from '@game-kit/plugin-tuning/pure';
import { blindToHidden, runEpisode, type EpisodeOptions, type ExperimentSpec, type RunOutcome } from '@game-kit/sim-tools';

type Trial = Pick<ExperimentSpec, 'scenario' | 'base' | 'policies'> & { seeds: readonly number[]; maxStepsPerRun: number };

export const experienceNotes = {
  source: 'sim',
  scope: '仅框架组。与结构审计共用规则、策略和种子顺序。只统计完局，未完或异常另列。步数从第一次操作算起，不代表秒数。',
  pacing: '动作后的 analysis.pacing.output > 0 计本步产出，synergyTriggered 计本步联动。无产出区间含首尾，等长取最早。缺测或无操作的局按指标列为未覆盖。',
  actions: 'families 按实际执行次数计，availableSteps 按有该动作族可选的步数计。完整输入序列不同不一定代表打法不同，重复也不表示喜欢。',
  pairs: '限三个策略都完局的同种子。技巧差为熟练减随机，失误敏感性为熟练减带失误策略的胜率。带失误策略不代表新手，差值不等于一次失误的代价。',
  humanReview: [
    '第一次动手前以为目标是什么？操作本身是否顺手、有趣？',
    '失败是否公平？为什么改走另一条路？有没有自己想追的目标？',
    '注意到哪次产出和联动？能解释原因、预测并亲手复现吗？',
    '同局重试和换局时想改变什么？什么内容值得回来？复玩意愿与实际回访需分别观察。',
  ],
};

function timing() {
  const byStep: Record<number, number> = {};
  const neverSeeds: number[] = [], uncoveredSeeds: number[] = [];
  let covered = 0;
  return {
    record(seed: number, valid: boolean, first: number | null) {
      if (!valid) {
        uncoveredSeeds.push(seed);
        return;
      }
      covered++;
      if (first === null) neverSeeds.push(seed);
      else byStep[first] = (byStep[first] ?? 0) + 1;
    },
    summary: () => ({ covered, uncoveredSeeds, byStep, never: covered ? neverSeeds.length : null, neverSeeds }),
  };
}

/** Reproduce runAuditCommand's authored episodes. Search probes never count as player actions. */
export function measureExperience<S, A extends { kind: string; decision: string }>(adapter: GameAdapter<S, A>, trial: Trial) {
  const scenario = adapter.scenarios.find(s => s.id === (trial.scenario ?? adapter.defaultScenario));
  const { isTerminal, isWin, resampleHidden, listAvailableActions, extractPacing } = adapter;
  if (!scenario || !isTerminal || !isWin || !resampleHidden || !listAvailableActions) {
    throw new Error(`Incomplete experience inputs for ${adapter.id}`);
  }
  const params = { ...buildDefaultValues(adapter.parameters), ...(trial.base === 'default' ? {} : trial.base) };
  const streams = new Map(trial.seeds.map((seed, trialIndex) => [seed, mixSeed(0x504c4159, trialIndex)]));
  const options: EpisodeOptions<S, A> = {
    createInitialState: seed => scenario.createInitialState(seed, params, createMemoryStorage()),
    applyAction: (state, action) => adapter.applyAction(state, action, params).state,
    policySeed: seed => streams.get(seed)!,
    isTerminal, detectAnomaly: adapter.detectAnomaly, maxStepsPerRun: trial.maxStepsPerRun,
  };

  const measure = (id: string) => {
    const authored = adapter.policies.find(p => p.id === id);
    if (!authored || !trial.policies.includes(id)) throw new Error(`${adapter.id}: missing policy ${id}`);
    const policy = blindToHidden(authored, resampleHidden);
    const outcomes = new Map<number, boolean>();
    const excluded: { seed: number; outcome: RunOutcome; steps: number; anomaly: string | null }[] = [];
    const output = timing(), synergy = timing();
    const byLength: Record<number, number> = {};
    let worst: { seed: number; from: number; to: number; length: number; decisions: string[] } | null = null;
    const families: Record<string, number> = Object.create(null);
    const availableSteps: Record<string, number> = Object.create(null);
    const offered = new Set<string>();
    const sequences = new Set<string>();
    let wins = 0, actions = 0, choiceSteps = 0;
    for (const seed of trial.seeds) {
      const { outcome, stepsExecuted, anomaly, history, inputs, state } = runEpisode(options, policy, seed);
      if (outcome !== 'completed') {
        excluded.push({ seed, outcome, steps: stepsExecuted, anomaly });
        continue;
      }
      const won = isWin(state);
      outcomes.set(seed, won);
      if (won) wins++;
      let outputKnown = stepsExecuted > 0, synergyKnown = stepsExecuted > 0;
      let firstOutput: number | null = null, firstSynergy: number | null = null;
      let dry = 0, longest = 0, end = 0;
      for (const [index, { kind }] of inputs.entries()) {
        const legal = listAvailableActions(history[index]!, params).availableActions;
        if (legal.length > 1) choiceSteps++;
        offered.clear();
        for (const action of legal) offered.add(action.kind);
        for (const family of offered) availableSteps[family] = (availableSteps[family] ?? 0) + 1;
        families[kind] = (families[kind] ?? 0) + 1;
        const step = index + 1;
        const sample = extractPacing?.(history[step]!, step, history);
        if (sample?.output == null || !Number.isFinite(sample.output)) outputKnown = false;
        else if (sample.output > 0) {
          firstOutput ??= step;
          dry = 0;
        } else if (++dry > longest) {
          longest = dry;
          end = step;
        }
        if (typeof sample?.synergyTriggered !== 'boolean') synergyKnown = false;
        else if (sample.synergyTriggered) firstSynergy ??= step;
      }
      actions += stepsExecuted;
      const decisions = inputs.map(a => a.decision);
      if (stepsExecuted) sequences.add(JSON.stringify(decisions));
      output.record(seed, outputKnown, firstOutput);
      synergy.record(seed, synergyKnown, firstSynergy);
      if (outputKnown) {
        byLength[longest] = (byLength[longest] ?? 0) + 1;
        if (longest > (worst?.length ?? 0)) worst = { seed, from: end - longest + 1, to: end, length: longest, decisions };
      }
    }
    const firstOutput = output.summary();
    return { outcomes, summary: {
      description: authored.description, runs: trial.seeds.length, completed: outcomes.size, excluded,
      wins, winRate: outcomes.size ? wins / outcomes.size : null,
      actions: actions ? { total: actions, choiceSteps, families, availableSteps, distinctSequences: sequences.size } : null,
      firstOutput, longestDrought: firstOutput.covered ? { byLength, worst } : null, firstSynergy: synergy.summary(),
    } };
  };

  const random = measure('random'), humanized = measure('humanized'), heuristic = measure('heuristic');
  const paired: number[] = [], excludedSeeds: number[] = [];
  for (const seed of trial.seeds) {
    if (heuristic.outcomes.has(seed) && random.outcomes.has(seed) && humanized.outcomes.has(seed)) paired.push(seed);
    else excludedSeeds.push(seed);
  }
  const compare = (other: Map<number, boolean>) => {
    const heuristicOnly: number[] = [], otherOnly: number[] = [], bothWon: number[] = [], bothLost: number[] = [];
    for (const seed of paired) {
      const skilled = heuristic.outcomes.get(seed), baseline = other.get(seed);
      if (skilled === baseline) (skilled ? bothWon : bothLost).push(seed);
      else (skilled ? heuristicOnly : otherOnly).push(seed);
    }
    return { winRateGap: paired.length ? (heuristicOnly.length - otherOnly.length) / paired.length : null,
      heuristicOnly, otherOnly, bothWon, bothLost };
  };
  return {
    policies: { random: random.summary, humanized: humanized.summary, heuristic: heuristic.summary },
    pairs: { pairedRuns: paired.length, excludedSeeds,
      skillGap: compare(random.outcomes), mistakeSensitivity: compare(humanized.outcomes) },
  };
}
