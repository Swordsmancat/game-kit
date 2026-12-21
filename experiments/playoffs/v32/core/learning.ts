import type { Ending, Rules } from '../../game';
import type { Lesson, Policy } from '../contract';

export const evidence = {
  scope: '知识层只用于框架作品。basic 只懂基本操作，local 用局部规律，plan 用后续计划。固定策略使用可见信息，不能代表真人学习速度。',
  comparison: '同一种子逐局比较。progressDelta 为后层减前层的终局进度，保留倒退。不同种子可能出现相同布局。',
  failure: 'step 为最早有证据的无胜算时刻，0 是开局。after 为之后实际操作数的下界。未知前缀不算可解。仅在结算时证实的失败记零，未完或未覆盖单列。',
  human: '重试变化只比较相同起点，结算成绩与中途进度分开看。操作差异不能说明意图或是否理解。',
};

const tiers = ['basic', 'local', 'plan'] as const;

type Previous = { finalProgress: number | null; score: number | null };

/** Each prefix includes the initial board. Only a proved upper bound can certify a doomed suffix. */
export function describeAttempt<S>(trace: readonly S[], inputs: readonly string[], end: Ending | null,
  lesson?: Pick<Lesson<S>, 'metric' | 'progress' | 'impossible'>, previous?: Previous) {
  if (trace.length !== inputs.length + 1) throw Error('Incomplete action trace');
  const progress = lesson ? trace.map(s => lesson.progress(s)) : null;
  if (progress?.some(v => !Number.isFinite(v))) throw Error('Non-finite mastery measure');
  const finalProgress = progress?.at(-1) ?? null;
  const score = end?.score ?? null;
  let loss: Loss | null = null;
  if (lesson) {
    for (let step = 0; step < trace.length - Number(!!end); step++) {
      const reason = lesson.impossible(trace[step]!);
      if (reason === null) continue;
      if (end?.won || !reason.trim()) throw Error(`Invalid impossibility proof at step ${step}`);
      loss = { step, reason, after: inputs.length - step, proof: 'rule' };
      break;
    }
    if (!loss && end && !end.won) loss = { step: inputs.length, reason: end.title, after: 0, proof: 'terminal' };
  }
  return {
    inputs, metric: lesson?.metric ?? null, progress, finalProgress, score,
    retryProgressDelta: previous?.finalProgress != null && finalProgress != null ? finalProgress - previous.finalProgress : null,
    retryScoreDelta: previous?.score != null && score != null ? score - previous.score : null,
    coverage: !lesson ? 'uncovered' : end?.won ? 'won' : loss ? 'proved' : 'unknown',
    unknownPrefixes: !lesson ? null : end?.won ? 0 : loss?.step ?? trace.length,
    loss,
  };
}

function play<S>(rules: Rules<S>, lesson: Lesson<S>, policy: Policy<S>, seed: number) {
  let state = rules.start(seed);
  const trace = [state], inputs: string[] = [];
  for (;;) {
    const end = rules.end(state);
    if (end) return { seed, won: end.won, outcome: end.title, ...describeAttempt(trace, inputs, end, lesson) };
    const move = policy.choose(state);
    if (inputs.length >= 40 || move === null || !rules.moves(state).includes(move)) {
      throw Error(`Invalid knowledge policy ${policy.knowledge} at seed ${seed}, step ${inputs.length + 1}: ${move}`);
    }
    state = rules.apply(state, move);
    inputs.push(move);
    trace.push(state);
  }
}

type Loss = { step: number; reason: string; after: number; proof: 'rule' | 'terminal' };
type Trial = {
  seed: number;
  won: boolean;
  inputs: readonly string[];
  loss: Loss | null;
  finalProgress: number | null;
};
function compare(before: Trial[], after: Trial[]) {
  const improved: number[] = [], regressed: number[] = [], bothWon: number[] = [], neitherWon: number[] = [];
  const changes = before.map((from, i) => {
    const to = after[i]!;
    (from.won ? to.won ? bothWon : regressed : to.won ? improved : neitherWon).push(from.seed);
    const at = from.inputs.findIndex((move, k) => move !== to.inputs[k]);
    return { seed: from.seed, firstChanged: at < 0 ? null : at + 1, progressDelta: to.finalProgress! - from.finalProgress! };
  });
  return { paired: before.length, improved, regressed, bothWon, neitherWon, changes };
}

export function measure<S>(rules: Rules<S>, lesson: Lesson<S>, seeds: readonly number[]) {
  if (!seeds.length || new Set(seeds).size !== seeds.length) throw Error('Expected distinct trial seeds');
  if (new Set(tiers.map(t => lesson[t].knowledge.trim())).size !== tiers.length) throw Error('Duplicate knowledge claims');
  function evaluate(policy: Policy<S>) {
    const runs = seeds.map(seed => play(rules, lesson, policy, seed));
    let worst: Trial | null = null;
    for (const run of runs) if (run.loss && run.loss.after > (worst?.loss?.after ?? -1)) worst = run;
    return { knowledge: policy.knowledge, wins: runs.filter(run => run.won).length, runs,
      longestProvenTail: worst && { seed: worst.seed, ...worst.loss, inputs: worst.inputs } };
  }
  const basic = evaluate(lesson.basic), local = evaluate(lesson.local), plan = evaluate(lesson.plan);
  return { metric: lesson.metric, basic, local, plan,
    basicToLocal: compare(basic.runs, local.runs), localToPlan: compare(local.runs, plan.runs) };
}
