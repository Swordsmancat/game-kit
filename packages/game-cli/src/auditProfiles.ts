import {
  AUDIT_ADVISORIES, AUDIT_GATES, type AuditGoal, type AuditProfile, type DiagnosticCheckResult, type GameAdapter,
} from '@game-kit/plugin-dev-console/pure';
import {
  formatConstraintKey,
  type ArchetypeEnvelopeReport, type BurstConcentrationReport, type CandidateComparisonResult, type DroughtTailReport,
  type FirstSynergyTimingReport, type PacingCurveReport, type SynergyLiftReport,
} from '@game-kit/sim-tools';
import type { AuditCommandRequest } from './auditCommand';

const presets = {
  'single-button': ['inputTiming'],
  action: ['inputTiming', 'collisionControl', 'tension', 'pacingCurve'],
  physics: ['inputTiming', 'collisionControl'],
  rhythm: ['inputTiming', 'beatSync'],
  management: ['cashFlow', 'dominantOption', 'skillGap', 'agency', 'tension', 'pacingCurve'],
  puzzle: ['solvability', 'expertPlay'],
  deckbuilding: ['buildImpact', 'actionEntropy', 'dominantOption', 'skillGap', 'agency', 'challenge', 'expertPlay',
    'synergy', 'synergyLift', 'firstSynergyTiming', 'burstConcentration', 'droughtTail'],
  'auto-battler': ['buildImpact', 'battleReadability', 'dominantOption', 'agency', 'challenge', 'expertPlay',
    'synergy', 'synergyLift', 'burstConcentration'],
  narrative: ['choiceConsequences', 'closure'],
  sandbox: ['expression', 'closure'],
} as const satisfies Record<AuditProfile, readonly AuditGoal[]>;

const evidence: Record<AuditGoal, string> = {
  inputTiming: '实机标记按下、松开与首次画面响应。同起点改变操作时机，逐帧比较延迟与结果。',
  collisionControl: '固定种子和初速度，改变输入，逐帧核对轨迹、碰撞边界、落点与可修正范围。',
  beatSync: '同步录制实机声音和画面，对齐输入、谱面节拍、判定与实际出声时间，比较早按和晚按。',
  cashFlow: '同资源起点比较消费、囤积和空等，记录逐步收支、等待时长和反向激励。可用 analyze --analyzer economy-flow --field 指定资源。',
  solvability: '保存可解路径，从疑似死局分叉尝试恢复。换题让玩家独立解答并描述用到的规律。',
  buildImpact: '同起点仅替换或移除一个组件、改变一个站位，比较触发前后的战局与代价。',
  battleReadability: '回看自动战斗录像，让玩家指出关键触发、受影响单位和改变战局的站位。',
  choiceConsequences: '从选择前的快照分叉，核对即时与延迟后果，请玩家描述所感知的差异。',
  expression: '保存同起点的不同作品与操作过程，请创作者描述意图和实际表达的差异。',
  closure: '记录玩家自然停下的时点，询问收尾感受与原因，区分满意结束和受阻退出。',
  actionEntropy: '提供可完成的策略与动作轨迹，核对统计使用的动作种类是否区分了实际选择。',
  dominantOption: '实现 listAvailableActions，提供同类可选项并扩大种子样本以覆盖多次真实选择。',
  skillGap: '指定两个不同的基线与目标策略，在相同种子上取得有效的主指标。',
  tension: '用 --field 指定可消耗资源，或用 extractPacing 提供有效 pressure 样本。',
  agency: '用至少两种策略完成同批种子，核对结果随打法的变化。',
  challenge: '提供真实的 isWin 规则与完整终局。无胜负时另取对应该体验的实机证据。',
  synergy: '通过 extractPacing.synergyTriggered 明确记录联动是否触发，另做同起点移除对照。',
  expertPlay: '提供 listAvailableActions、resampleHidden、isTerminal，启用搜索并取得配对终局。',
  pacingCurve: '通过 extractPacing 或资源字段在多个进度区间记录有效压力。',
  synergyLift: '用 extractBuildTags 记录组件，增加单独与共同出现的样本，另做同起点移除对照。',
  archetypeEnvelopes: '在实验中声明 archetypeEnvelopes，标记流派并采集每类成型后的胜负。',
  firstSynergyTiming: '记录完整对局中首次出现 synergyTriggered 的进度。',
  burstConcentration: '用 extractPacing.burstValue 记录有效爆发量。',
  droughtTail: '用 extractPacing.droughtMiss 明确记录每次抽取或刷新是否落空。',
};

export interface AuditScope {
  readonly profiles: readonly AuditProfile[];
  readonly goals: readonly AuditGoal[];
}

/** Resolve the user's scope before any adapter code runs. Results cannot choose the scope. */
export function selectAuditScope(req: AuditCommandRequest): AuditScope {
  const profiles = req.profiles ? [...req.profiles] : [];
  const goals = new Set<AuditGoal>();
  for (const profile of profiles) for (const goal of presets[profile]) goals.add(goal);
  for (const goal of req.goals ?? []) goals.add(goal);
  if (req.field || req.lowThreshold !== undefined) goals.add('tension');
  if (req.baselinePolicy || req.targetPolicy) goals.add('skillGap');
  if (req.experiment?.archetypeEnvelopes) goals.add('archetypeEnvelopes');
  return { profiles, goals: [...goals] };
}

type Gate = typeof AUDIT_GATES[number];
type Status = 'pass' | 'fail' | 'warn' | 'uncovered';
type GateStatuses = Readonly<Record<Gate, Status>> & {
  readonly validation: Status;
  readonly invalidStates?: Status;
  readonly constraints?: Status;
  readonly visual?: Status;
};

interface Simulation {
  readonly base: CandidateComparisonResult<unknown>;
  readonly samePolicy: boolean;
  readonly synergySampled: boolean;
  readonly droughtSampled: boolean;
  readonly advisory: {
    readonly pacingCurve: PacingCurveReport;
    readonly synergyLift: SynergyLiftReport;
    readonly archetypeEnvelopes: ArchetypeEnvelopeReport | null;
    readonly firstSynergyTiming: FirstSynergyTimingReport | null;
    readonly burstConcentration: BurstConcentrationReport | null;
    readonly droughtTail: DroughtTailReport | null;
  };
}

/** Interpret the existing measurements only. Never set the command's success or strict verdict here. */
export function diagnoseAudit(scope: AuditScope, adapter: GameAdapter,
  statuses: GateStatuses, validation: unknown, simulation?: Simulation) {
  const risks: { id: string; status: 'fail' | 'warn' }[] = [];
  const uncovered: { id: string; next: string }[] = [];
  const measured: AuditGoal[] = [];
  const gap = (id: string, next: string) => uncovered.push({ id, next });
  const notApplicable = [
    ...AUDIT_GATES.filter(id => !scope.goals.includes(id) && statuses[id] !== 'fail'),
    ...AUDIT_ADVISORIES.filter(id => !scope.goals.includes(id)),
  ];

  // Include failures even when an optional gate such as expertPlay is outside the requested scope.
  for (const [id, status] of Object.entries(statuses)) {
    if (status === 'fail') risks.push({ id, status });
  }
  const checks = validation as { passed: DiagnosticCheckResult[]; failed: DiagnosticCheckResult[]; uncovered: DiagnosticCheckResult[] };
  if (checks && !checks.passed.length && !checks.failed.length && !checks.uncovered.length) {
    gap('validation', '注册内容校验或项目诊断，核对游戏自身的验收条件。');
  }
  for (const check of checks?.uncovered ?? []) gap(`validation.${check.id}`, check.summary);
  if (statuses.visual === 'uncovered') gap('visual', '提供实机画面和配套元数据，或至少两帧连续截图。');
  const noPolicies = adapter.policies.length === 0;
  if (!simulation || noPolicies) {
    gap('simulation', !simulation ? '缺少策略或指标，仅做静态检查。注册策略和指标，或采集实机输入与结果。'
      : '没有注册策略。随机与搜索轨迹只供排查，请提供代表实际玩法的策略或真人记录。');
  }
  let incomplete = false;
  if (simulation) {
    if (!adapter.detectAnomaly) gap('invalidStates', '实现 detectAnomaly，逐步检查项目定义的非法状态。');
    for (const [id, metric] of Object.entries(simulation.base.overallMetrics)) {
      if (!metric.applicableRuns) gap(`metrics.${id}`, '核对指标提取与终局条件，提供有有效读数的对局。');
    }
    for (const result of simulation.base.constraints) {
      if (result.status !== 'uncovered') continue;
      const { constraint, coverage } = result;
      if (coverage) {
        gap(`constraints.${formatConstraintKey(constraint)}`, `有效样本 ${coverage.applicableRuns}/${coverage.totalRuns}，请核对适用条件和样本量。`);
      } else {
        gap(`constraints.${constraint.metric}`, '补齐约束指标的有效样本后重新检查。');
      }
    }
    for (const run of Object.values(simulation.base.byPolicy)) {
      if (run.earlyStoppedRuns || run.timedOutRuns) {
        incomplete = true;
        gap(`simulation.${run.policyId}`, '存在未结束的对局。核对策略停止条件，必要时增加 maxStepsPerRun。');
      }
    }
  }

  function classify(id: AuditGoal, status: Status) {
    if (status === 'uncovered') gap(id, evidence[id]);
    if (status === 'warn') risks.push({ id, status });
    if (status === 'pass') measured.push(id);
  }
  for (const id of scope.goals) {
    // A completed run or a positive score can stand in for a win in some legacy reports.
    // Those proxies must not be presented as measured victories here.
    if (!adapter.isWin && (id === 'challenge' || id === 'agency' || id === 'expertPlay' || id === 'synergyLift' || id === 'archetypeEnvelopes')) {
      gap(id, `没有 isWin，不能用分数或结束代替胜负。${evidence[id]}`);
      continue;
    }
    if (!simulation || noPolicies) {
      gap(id, evidence[id]);
      continue;
    }
    // These reports can count interrupted episodes as final states in the raw simulation.
    if (incomplete && (id === 'synergyLift' || id === 'archetypeEnvelopes' || id === 'skillGap')) {
      gap(id, `存在未结束的对局。${evidence[id]}`);
      continue;
    }
    const a = simulation.advisory;
    switch (id) {
      case 'pacingCurve':
        classify(id, !a.pacingCurve.buckets.some(b => b.pressureDeltaFromPrev !== null) ? 'uncovered'
          : a.pacingCurve.flatlineDetected || a.pacingCurve.lateCliffDetected ? 'warn' : 'pass');
        break;
      case 'synergyLift':
        if (a.synergyLift.lowImpactTags.length) risks.push({ id, status: 'warn' });
        if (!a.synergyLift.synergyPairs.length) gap(id, evidence[id]);
        else if (!a.synergyLift.lowImpactTags.length) measured.push(id);
        break;
      case 'archetypeEnvelopes': {
        const entries = a.archetypeEnvelopes?.entries;
        if (!entries?.length) gap(id, evidence[id]);
        else for (const entry of entries) {
          const key = `${id}.${entry.archetype}`;
          if (!entry.formedRuns) gap(key, evidence[id]);
          else if (!entry.withinGlobalCap || !entry.withinTargetBand) risks.push({ id: key, status: 'warn' });
        }
        if (entries?.length && entries.every(e => e.withinGlobalCap && e.withinTargetBand)) measured.push(id);
        break;
      }
      case 'firstSynergyTiming': classify(id, a.firstSynergyTiming?.triggeredRuns ? 'pass' : 'uncovered'); break;
      case 'burstConcentration': classify(id, a.burstConcentration?.totalRuns ? 'pass' : 'uncovered'); break;
      case 'droughtTail': classify(id, simulation.droughtSampled && a.droughtTail?.totalRuns ? 'pass' : 'uncovered'); break;
      case 'skillGap': classify(id, simulation.samePolicy ? 'uncovered' : statuses[id]); break;
      case 'synergy': classify(id, simulation.synergySampled ? statuses[id] : 'uncovered'); break;
      case 'actionEntropy': case 'dominantOption': case 'tension': case 'agency': case 'challenge': case 'expertPlay':
        classify(id, statuses[id]);
        break;
      default: gap(id, evidence[id]); // Requires independent evidence outside this simulation.
    }
  }
  return { ...scope, risks, uncovered, notApplicable, measured };
}
