import { existsSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { readMemory } from '../design-memory.mjs';
import { assertProject, projectScope, runtimeIdentity } from './project.mjs';
import { diagnose, validateRequired } from './comparison.mjs';
import { diagnosticOptions, diagnosticHandoff } from './handoff.mjs';
import { checkPair, readJson, readRun, saveJson } from './evidence.mjs';

const usage = `node scripts/play-evidence/acceptance.mjs --audit FILE --seed N [--scenario ID] [--project DIR]
  [--decision ID | --intent TEXT] [--action TEXT] [--expect TEXT] [--counterexample TEXT]
  [--playable FILE] [DIR_A DIR_B] [--require FIELD ...] [--feedback-consented] [--out FILE]
  [--fun-lab TRIALS.json ...] [--readability TRACKS.json ...] [--decision-samples SAMPLES.json ...]`;
const review = {
  inputTiming: '逐帧核对按下、松开与实际响应。动作首次被读到的时间不能代替输入延迟。',
  collisionControl: '对照连续轨迹、接触时刻和落点，检查能否补救。',
  beatSync: '对齐输入、规则、呈现与实际声轨。音频信号不能证明节拍同步。',
  cashFlow: '逐步核对资源、支出和等待代价，不能仅比较终值。',
  buildImpact: '核对是否只改了一件组件或一个站位，比较触发过程和代价。',
  battleReadability: '需由玩家辨认关键触发和受影响单位。',
  choiceConsequences: '对比即时与延迟后果，再确认玩家能否解释差异。',
  expression: '比较作品差异，并由创作者解释原意。',
  closure: '确认自然停止位置和原因，区分满意与受阻。',
};

function checkVersion(audit, data) {
  if (['game', 'gameVersion', 'contentVersion'].some(k => !data[k] || audit[k] !== data[k])) {
    throw new Error('VERSION_MISMATCH 游戏、规则或内容版本不符');
  }
}

function checkStart(scope, record) {
  if (record.sceneId !== scope.scenario || record.seed !== scope.seed ||
      !isDeepStrictEqual(record.initialOverrides ?? {}, scope.base)) {
    throw new Error('START_MISMATCH 场景、种子或起始参数与声明不符');
  }
}

function readPair(dirs, scope, audit, runCommand, dispatcherActionCheck, project, runtime, required) {
  const paths = dirs.map(dir => realpathSync(dir));
  if (paths[0] === paths[1]) throw new Error('需要两次独立录制');
  const runs = paths.map(readRun);
  for (const run of runs) {
    assertProject(run, project);
    const captured = run.timeline.capture;
    if (captured && runtime && (captured.apiSha256 !== runtime.apiSha256 || captured.sdkVersion !== runtime.sdkVersion)) {
      throw new Error('VERSION_MISMATCH 录制时的适配器或 SDK 不匹配');
    }
  }
  const delivery = checkPair(runs[0], runs[1], project?.root);
  const { start } = runs[0];
  checkStart(scope, start);
  const fresh = runCommand('execute', { includeRepro: true, plan: {
    scenario: scope.scenario, seed: scope.seed, overrides: scope.base, steps: [],
  } }).repro;
  if (!isDeepStrictEqual(fresh.initialState, start.initialState) || fresh.origin === 'synthetic' ||
      start.origin === 'synthetic') throw new Error('START_MISMATCH 无法从同版本正常开局重建起点');
  runCommand('replay.run', { record: start });
  const states = [];
  const captures = runs.map(({ game, start, replay, source, errors, timeline, audio, warnings, checksums, recordedAt }, i) => {
    checkVersion(audit, { game, gameVersion: start.gameVersion, contentVersion: start.contentVersion });
    const synthetic = dispatcherActionCheck(replay);
    if (synthetic || replay.configHash !== fresh.configHash || start.configHash !== fresh.configHash ||
        replay.steps.some(s => s.tuningOverrides !== undefined)) throw new Error('START_MISMATCH 存在调试输入或规则参数变化');
    if (errors.length || !timeline.inputs.length || !timeline.observations.length) throw new Error(`录制不完整 ${paths[i]}`);
    if (!replay.configHash || !replay.checkpoints.some(cp => cp.stepIndex === replay.steps.length)) {
      throw new Error('缺少终态检查点或参数哈希');
    }
    const result = runCommand('replay.run', { record: replay });
    if (!result.verifiedCheckpoints) throw new Error('没有可核对的检查点');
    states.push(result.finalState);
    return { dir: paths[i], source, recordedAt, origin: start.origin, configHash: start.configHash,
      device: timeline.device, timing: timeline.timing, prefix: start.steps.length, inputs: timeline.inputs.length,
      actions: replay.steps.length - start.steps.length, durationMs: timeline.durationMs, audio, warnings, checksums,
      measurements: timeline.measurements };
  });
  const [a, b] = runs;
  return { captures, delivery, diagnostics: diagnose(a, b, required), sameFinalState: isDeepStrictEqual(...states),
    sameRuleInputs: isDeepStrictEqual(a.replay.steps, b.replay.steps),
    sameDevice: Boolean(a.timeline.device && isDeepStrictEqual(a.timeline.device, b.timeline.device)) };
}

async function main() {
  const options = { ...diagnosticOptions, require: { type: 'string', multiple: true },
    'feedback-consented': { type: 'boolean' }, help: { type: 'boolean' } };
  for (const key of ['audit', 'scenario', 'seed', 'decision', 'intent', 'action', 'expect', 'counterexample', 'playable', 'out', 'project']) {
    options[key] = { type: 'string' };
  }
  const { values: args, positionals: dirs } = parseArgs({ options, allowPositionals: true });
  if (args.help) return console.log(usage);
  if (!args.audit || !/^\d+$/.test(args.seed) || Number(args.seed) > 0xffffffff ||
      (args.decision && args.intent) || (dirs.length && dirs.length !== 2)) throw new Error(usage);
  const game = readJson(args.audit).game;
  const project = projectScope(args.project, game);
  const runtime = await runtimeIdentity(project, game);
  const { createGameCliDispatcher, loadBuiltinGameAdapters } = await import(pathToFileURL(runtime.bundle).href);
  const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  const report = linkEvidence(dispatcher, args, dirs, runtime);
  if (args.out) saveJson(args.out, report);
  console.log(JSON.stringify(report, null, 2));
  if (!report.audit.ok || !report.linked) process.exitCode = 1;
}

export function linkEvidence(dispatcher, args, dirs, runtime) {
  const required = validateRequired(args.require);
  const audit = readJson(args.audit);
  const project = projectScope(args.project, audit.game);
  const goals = audit.diagnosis?.goals;
  if (audit.source !== 'sim' || typeof audit.ok !== 'boolean' || !audit.gateStatuses || !Array.isArray(goals) || !goals.length) {
    throw new Error('请先用 audit --profiles 或 --goals 声明目标，传入 artifacts.auditReport');
  }
  const scope = { scenario: args.scenario ?? audit.simulation?.scenario, seed: Number(args.seed), base: audit.simulation?.base ?? {} };
  if (!scope.scenario) throw new Error('静态审计请另指定 --scenario');
  const { action, expect, counterexample, intent } = args;
  const handoff = { intent, action, expect, counterexample };
  if (args.decision) {
    const memory = readMemory(audit.game, project?.root);
    const activeContracts = [
      ...(memory.contracts?.lockedInvariants ?? []),
      ...(memory.contracts?.hardBans ?? []),
      ...(memory.contracts?.uxContracts ?? []),
    ];
    const decision = [...memory.decisions, ...activeContracts, ...memory.open].find(d => d.id === args.decision);
    if (!decision) throw new Error('设计记忆中没有这条有效决定或开放问题');
    handoff.decision = decision;
  }
  const runCommand = (command, options) => {
    const response = dispatcher.dispatch({ command, game: audit.game, ...options });
    if (!response.ok) throw new Error(`${response.error.code} ${response.error.message}`);
    return response.data;
  };
  const uncovered = [...audit.diagnosis.uncovered];
  const evidence = { feedback: [] };
  const gap = (id, next) => uncovered.push({ id, next });
  const otherSeeds = audit.simulation?.seeds.filter(seed => seed !== scope.seed) ?? [];
  if (otherSeeds.length) gap('scope.otherSeeds', `本次仅关联种子 ${scope.seed}。其他审计种子另行取证：${otherSeeds.join(', ')}`);
  let mismatch;
  try {
    const game = runCommand('inspect');
    checkVersion(audit, game);
    if (!game.scenarios.some(s => s.id === scope.scenario) || (audit.simulation &&
        (audit.simulation.scenario !== scope.scenario || !audit.simulation.seeds.includes(scope.seed)))) {
      throw new Error('START_MISMATCH 所选场景或种子不在审计范围内');
    }
  } catch (error) {
    mismatch = error.message;
    gap('audit.scope', mismatch);
  }
  if (args.playable && !goals.includes('solvability')) throw new Error('关联逐关证据须先声明 solvability');
  if (goals.includes('solvability')) {
    if (!args.playable || mismatch) gap('solvability.route', mismatch ?? '缺少逐关报告');
    else try {
      const report = readJson(args.playable);
      checkVersion(audit, report);
      if (report.source !== 'sim' || !report.record || !Array.isArray(report.levels)) throw new Error('缺少逐关报告来源或原始路线');
      checkStart(scope, report.record);
      // Recompute under the installed adapter. A stored verdict alone cannot establish reachability.
      const result = runCommand('verify.playable', { record: report.record, level: report.level ?? undefined });
      if (!isDeepStrictEqual(result.levels, report.levels)) throw new Error('重验结果与原报告不符');
      evidence.playable = { path: resolve(args.playable), source: 'sim', ...result };
      for (const row of result.levels) {
        if (row.status !== 'verified-win') gap(`solvability.${row.level}`, row.invalidReason ?? row.status);
      }
      if (!result.levels.length || result.levels.length !== result.coverage.declaredLevels) gap('solvability.route', '未覆盖全部声明关卡');
    } catch (error) { gap('solvability.route', error.message); }
  }
  // Evaluate only the observable claim. A readable pair never proves a free-text expectation.
  const coverage = [];
  const route = evidence.playable;
  const verifiedRoute = Boolean(route?.verified && route.levels.length && route.levels.length === route.coverage.declaredLevels &&
    route.levels.every(row => row.status === 'verified-win'));
  if (goals.includes('solvability')) {
    coverage.push({ goal: 'solvability', evidence: 'playable', status: verifiedRoute ? 'verified' : 'uncovered',
      limit: '仅限本次种子与所列关卡的合法路线，不证明其他路线不会卡死。' });
  }
  const pairedGoals = goals.filter(goal => Object.hasOwn(review, goal));
  if ((dirs.length || required.length) && !pairedGoals.length) throw new Error('请先声明实机对照的诊断目标');
  if (pairedGoals.length) {
    let reason = mismatch;
    if (!dirs.length) reason ??= '缺少同起点的两次录制';
    if (!reason) {
      try {
        const adapter = dispatcher.manager.getAdapter(audit.game);
        evidence.pair = readPair(dirs, scope, audit, runCommand, replay =>
          replay.origin === 'synthetic' || replay.steps.some(s => adapter.isSyntheticAction?.(s.input)), project, runtime, required);
      } catch (error) { reason = error.message; }
    }
    const pair = evidence.pair;
    for (const item of pair?.diagnostics.conditions ?? []) {
      if (item.required && item.status !== 'same') gap(`pair.${item.field}`, `呈现条件 ${item.status}，检查同名节点实测值`);
    }
    if (pair && pair.delivery.status !== 'same') {
      gap('pair.delivery', pair.delivery.status === 'changed' ? '两次实机资源不同或当前文件已变，请按当前版本重录。' :
        '无法核实同版实机资源，请检查两次加载范围及本机文件。旧录制只供历史复查。');
    }
    for (const goal of pairedGoals) {
      const missingAudio = goal === 'beatSync' && pair?.captures.some(c => c.audio !== 'signal');
      if (reason) gap(`${goal}.pair`, reason);
      else {
        if (!pair.diagnostics.sameSetup) gap(`${goal}.device`, '设备或呈现条件不同或未记录');
        if (missingAudio) gap('beatSync.audio', '未核实两段声轨信号');
        gap(`${goal}.review`, review[goal]);
      }
      const status = pair?.delivery.status === 'changed' || (reason && dirs.length) ? 'mismatch' :
        pair?.delivery.status !== 'same' || !pair.diagnostics.sameSetup || missingAudio ? 'uncovered' : 'needs-human';
      coverage.push({ goal, evidence: 'pair', status, limit: reason ?? review[goal] });
    }
    if (args['feedback-consented']) {
      for (const capture of evidence.pair?.captures ?? []) {
        if (capture.source !== 'manual') continue;
        const path = join(capture.dir, 'feedback.json');
        if (!existsSync(path)) continue;
        try {
          const feedback = readJson(path);
          if (feedback.source !== 'self-report' || !feedback.text?.trim()) throw new Error('玩家自述缺少来源或内容');
          evidence.feedback.push({ path, source: feedback.source, at: feedback.at, consent: 'declared-by-operator' });
        } catch (error) { gap('feedback', error.message); }
      }
      if (!evidence.feedback.length) gap('feedback', '没有来自有效手动录制的玩家自述');
    }
  }
  const linked = !mismatch && (!goals.includes('solvability') || verifiedRoute) &&
    (!pairedGoals.length || (evidence.pair?.delivery.status === 'same' && evidence.pair.diagnostics.sameSetup));
  if (Object.keys(diagnosticOptions).some(key => args[key])) {
    const { diagnostics } = diagnosticHandoff(args, { game: audit.game, project: project?.identity, pair: evidence.pair });
    handoff.diagnostics = diagnostics;
    for (const [i, item] of diagnostics.entries()) {
      if (item.association.status !== 'recorded-input') gap(`diagnostic.${i}`, item.association.reason);
    }
  }
  return { auditPath: resolve(args.audit), audit, scope, handoff: { ...handoff, coverage }, linked, evidence, uncovered };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
