import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareGameKitBundle } from '../gameKitBuild.mjs';
import { readJson, saveJson } from './evidence.mjs';
import { auditReview, conditionKeys, describeRun, digest, inspectCapture, reviewSession, trialDirectory } from './persona-evidence.mjs';
import { describePanel } from './persona-summary.mjs';
import { runStudyCommand, studyUsage } from './persona-study.mjs';
import { runForkCommand, forkUsage, verifyForkReport } from './persona-fork.mjs';
import { buildFeedback } from './persona-feedback.mjs';
import { protocolFor, receipt, selectRoster } from './persona-protocol.mjs';
import { applyAnalysis, runAnalysis, runReview } from './persona-roles.mjs';
import { summarizeTimings } from './persona-timing.mjs';
import { regressionUsage, runRegressionCommand } from './persona-regression.mjs';
import { criteria, retestUsage, runRetestCommand } from './persona-retest.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
let cachedPersonasModule;
export async function loadPersonasModule(repoRoot = REPO_ROOT) {
  if (cachedPersonasModule && repoRoot === REPO_ROOT) return cachedPersonasModule;
  const mod = await import(pathToFileURL(await prepareGameKitBundle(repoRoot, 'personas')).href);
  if (repoRoot === REPO_ROOT) cachedPersonasModule = mod;
  return mod;
}

function openPanel(panelDir) {
  const { panelSha256, ...panel } = readJson(join(panelDir, 'panel.json'));
  // Legacy metadata included mutable attachments. It can be audited but not amended.
  if (panel.formatVersion !== 1 && (panel.formatVersion !== 2 || digest(JSON.stringify(panel)) !== panelSha256)) {
    throw new Error('PANEL_CHANGED 评测条件或阵容已变更，请新建批次');
  }
  return panel;
}

function assertCurrent(panel) {
  if (panel.formatVersion !== 2) throw new Error('历史批次只允许 validate。请新建批次并以 shared 挂载原始记录');
}

function buildBlankReviewTemplate(persona, panel) {
  return {
    panelId: panel.panelId, personaId: persona.id, isolated: true, evidenceSource: 'synthetic-persona',
    domains: Object.fromEntries(Object.keys(persona.domainWeights).map(id => [id, {
      score: panel.notApplicable[id] ? 'not-applicable' : 'uncovered',
      reach: 'unreached', fact: '', summary: '', preference: '', evidence: [],
      uncoveredReason: panel.notApplicable[id] || 'pending-playtest',
    }])),
    vetoTriggered: [], vetoChecks: {}, verdict: 'mixed',
    facts: { bestMoment: '', worstOrBoringMoment: '', exploitOrConfusion: '' },
  };
}

export async function initPersonaPanel({ genreId, preset = 'standard', includePersonas = [], label = '', sharedRunDir,
  mode, focus, roles, budget, concurrency, personaIds, clock, view, plan,
  outRoot = join(REPO_ROOT, 'test-results', 'persona-panels'), repoRoot = REPO_ROOT, conditions = {}, notApplicable = {} }) {
  const personas = await loadPersonasModule(repoRoot);
  const selection = selectRoster(personas, genreId, { mode, preset, includePersonas, personaIds });
  if (mode && sharedRunDir) throw new Error('独立模式不接受共享素材');
  if (!['fast', 'standard', 'full'].includes(preset)) throw new Error('Unknown preset');
  if (!notApplicable || typeof notApplicable !== 'object' || Array.isArray(notApplicable) ||
      Object.entries(notApplicable).some(([id, reason]) => !personas.EVALUATION_DOMAIN_IDS.includes(id) || typeof reason !== 'string' || !reason.trim())) {
    throw new Error('不适用项须提供域名和明确理由');
  }
  const locked = Object.fromEntries(conditionKeys.map(key => {
    const value = conditions[key] ?? 'unknown';
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid condition ${key}`);
    return [key, value.trim()];
  }));
  const protocol = protocolFor({ mode, focus, roles, budget, concurrency, model: locked.model, count: selection.entries.length, clock, view });
  if (plan !== undefined) {
    const checks = criteria(structuredClone(plan));
    if (!protocol || checks.some(c => !c.criterion || c.personaIds.some(id => !selection.entries.some(e => e.persona.id === id)))) {
      throw new Error('预登记需要独立模式、行为判据 criterion 和本批次画像');
    }
    protocol.checks = checks;
  }
  mkdirSync(outRoot, { recursive: true });
  const panelDir = mkdtempSync(join(resolve(outRoot), `panel-${genreId}-`));
  for (const sub of ['briefs', 'explore', 'reviews']) mkdirSync(join(panelDir, sub));
  const panelId = basename(panelDir);
  const roster = selection.entries.map(e => ({ personaId: e.persona.id, tier: e.tier,
    originalWeight: e.originalWeight, normalizedWeight: e.normalizedWeight }));
  const panel = { formatVersion: 2, panelId, label: label || panelId, createdAt: new Date().toISOString(),
    genreId, genreZhName: selection.genre.zhName, preset: selection.preset, roster, conditions: locked, notApplicable, protocol };
  const panelPath = join(panelDir, 'panel.json');
  saveJson(panelPath, { ...panel, panelSha256: digest(JSON.stringify(panel)) });
  const briefFiles = {};
  for (const { persona: p } of selection.entries) {
    const explore = join(panelDir, 'explore', `${p.id}.json`);
    const json = join(panelDir, 'briefs', `${p.id}.json`);
    const md = join(panelDir, 'briefs', `${p.id}.md`);
    // Only the neutral exploration card is ever sent to a playing controller.
    saveJson(explore, { personaId: p.id, zhName: p.zhName, primaryMotivations: p.primaryMotivations, behavior: p.behavior });
    saveJson(json, { panelId, persona: p, domains: personas.EVALUATION_DOMAINS, barsScale: personas.BARS_SCALE_DEFINITIONS,
      reviewTemplate: buildBlankReviewTemplate(p, panel) });
    writeFileSync(md, [
      `# ${p.zhName} · 事后评审`, '', '仅在该阶段的轨迹封存后阅读本卡。用自己的 packets 文件中 reviewTemplate 作答，保存到同批次 reviews 目录。',
      '先看完整操作前后帧。分别填 fact（发生什么）、summary（体验判断）、preference（个人偏好，可空）。有分项时删去该项 uncoveredReason。',
      '1 阻断、2 明显不足、3 平常、4 突出、5 值得主动推荐。选 observed 或 operated，后者需带 stepIndex 的操作证据。未体验保留 uncovered 和原因。',
      '看不懂标价归交互。核实后果用 verified，须引用有预期和结果的操作。经济须引用 choice 阶段已观察到成功的购买，另填 choice、forkDigest 和 metric 引用 fork。',
      '否决须在 vetoChecks 下按条款 ID 记录 counterexample、reason、confirmed 和复核操作 evidence。不能将没有看到推断成没有功能。',
      '同一原因可填相同 rootCause。无法确认时保留各自事实，不按低分猜原因。',
      ...(protocol ? [`评审请求 ${protocol.roles.review.model}:${protocol.roles.review.effort}。仅按已收到的实际模型回执填写 execution。`] : []),
      ...p.vetoTriggers.map(v => `- ${v.id} (${v.domain}) ${v.description}`),
    ].join('\n') + '\n');
    briefFiles[p.id] = { json, md, explore };
    if (sharedRunDir) attachPersonaRun({ panelDir, personaId: p.id, runDir: sharedRunDir });
  }
  return { panelDir, panelPath, panelId, genreId, preset: selection.preset, protocol, roster, briefFiles, reviewsDir: join(panelDir, 'reviews') };
}

function trialFor(options, panel, personaId) {
  const { panelDir, phase = 'shared', round = 1 } = options;
  if (!panel.roster.some(r => r.personaId === personaId)) throw new Error(`Unexpected persona ${personaId}`);
  const dir = trialDirectory(resolve(panelDir), phase, round);
  return { panel, phase, round, personaId, dir, packet: join(dir, 'packets', `${personaId}.json`),
    pointer: join(dir, 'attachments', `${personaId}.json`) };
}

export function attachPersonaRun(options) {
  const { panelDir, personaId, playtestRecordPath, runDir } = options;
  const panel = openPanel(panelDir);
  assertCurrent(panel);
  const trial = trialFor(options, panel, personaId);
  const { phase, round, dir } = trial;
  if (panel.protocol && (phase === 'shared' || (phase === 'guided' && panel.protocol.mode === 'quick'))) {
    throw new Error('采集阶段不符合本批模式');
  }
  if (runDir && !existsSync(join(runDir, 'play.webm'))) throw new Error('Video missing');
  const attachment = { ...(runDir && { runDir: resolve(runDir) }), ...(playtestRecordPath && { playtestRecordPath: resolve(playtestRecordPath) }) };
  const capture = inspectCapture(attachment, trial);
  if (phase === 'guided') {
    const blind = trialFor({ panelDir, phase: 'blind', round }, panel, personaId);
    const prior = readJson(blind.pointer);
    const opening = inspectCapture(prior, blind);
    if (prior.seal !== opening.seal || !opening.record.trialId || opening.record.trialId !== capture.record.trialId ||
        Date.parse(opening.record.finishedAt) > Date.parse(capture.record.startedAt)) throw new Error('BLIND_RECORD_CHANGED');
    attachment.openingSeal = prior.seal;
  }
  const { sessionId, seal, durationMs, media, stopReason, recording } = capture;
  const { reviewTemplate } = readJson(join(panelDir, 'briefs', `${personaId}.json`));
  const stopped = stopReason === 'voluntary';
  Object.assign(reviewTemplate, { sessionId: reviewSession(trial, capture), captureSessionId: sessionId,
    captureSeal: seal, phase, round, playDurationSec: durationMs / 1000, completed: !stopped });
  if (stopped) reviewTemplate.quitPoint = { atSec: durationMs / 1000, reason: capture.record.stopDetail,
    evidence: { sessionId, kind: 'frame', ref: capture.record.frames.at(-1) } };
  const steps = media.steps.map(({ stepIndex, frame, ...rest }) => ({ ...rest, frame, stepIndex,
    evidence: { sessionId, stepIndex, kind: 'frame', ref: frame } }));
  const packet = { reviewTemplate, stopReason, durationMs, steps, frames: media.frames, video: media.videoSrc,
    decisions: describeRun(capture, trial).decisions, stopDetail: capture.record?.stopDetail, captureError: capture.record?.captureError,
    audio: recording?.audio ?? 'uncovered', replay: recording?.checksums['replay.json'],
    metrics: capture.record?.metrics };
  for (const sub of ['attachments', 'packets', 'reviews']) mkdirSync(join(dir, sub), { recursive: true });
  if (existsSync(trial.pointer) || existsSync(trial.packet)) throw new Error('此轨迹已封存，换新轮次采集');
  saveJson(trial.packet, packet);
  saveJson(trial.pointer, { ...attachment, seal, packetDigest: digest(JSON.stringify(packet)) });
  return { panelDir, personaId, attachment, packet: trial.packet, reviewsDir: join(dir, 'reviews'), phase, round };
}

async function assess(options) {
  const { panelDir, phase = 'shared', round = 1, reviewFile, forkFile } = options;
  const panel = openPanel(panelDir);
  const dir = trialDirectory(resolve(panelDir), phase, round);
  if (panel.protocol && phase === 'shared') throw new Error('独立模式请指定 --phase blind 或 guided');
  const personas = await loadPersonasModule(options.repoRoot);
  const fork = forkFile && readJson(forkFile);
  if (fork && !verifyForkReport(fork, panel.conditions)) throw new Error('FORK_UNVERIFIED 分叉不完整或与评测条件不符');
  const captures = new Map();
  const runs = [];
  const issues = [];
  const fail = (personaId, code, message) => issues.push({ personaId, code, message, severity: 'error' });
  for (const { personaId } of panel.roster) {
    const trial = trialFor(options, panel, personaId);
    const legacy = panel.formatVersion === 1;
    if (!legacy && !existsSync(trial.pointer)) continue;
    try {
      const attachment = legacy ? panel.attachments?.[personaId] : readJson(trial.pointer);
      if (!attachment) continue;
      const capture = inspectCapture(attachment, trial);
      if (phase === 'guided') {
        const blind = trialFor({ panelDir, phase: 'blind', round }, panel, personaId);
        const opening = inspectCapture(readJson(blind.pointer), blind);
        if (attachment.openingSeal !== opening.seal) throw new Error('BLIND_RECORD_CHANGED');
      }
      if (!legacy && (attachment.seal !== capture.seal || attachment.packetDigest !== digest(JSON.stringify(readJson(trial.packet))))) {
        throw new Error('CAPTURE_CHANGED 已封存的素材或评审包发生变化');
      }
      const run = describeRun(capture, trial);
      if (panel.protocol && !run.captureError) {
        receipt(run, panel.protocol.roles.play);
        if (run.concurrency !== panel.protocol.concurrency || run.budget !== panel.protocol.budget ||
            phase === 'shared' || (phase === 'guided' && panel.protocol.mode === 'quick')) throw new Error('采集与封存协议不符');
      }
      captures.set(personaId, capture);
      runs.push(run);
    } catch (error) { fail(personaId, 'INVALID_CAPTURE', error.message); }
  }
  if (phase !== 'shared') {
    for (const run of runs) {
      if (runs.some(r => r !== run && (r.sessionId === run.sessionId || r.trajectoryId === run.trajectoryId))) {
        run.independent = false;
        fail(run.personaId, 'REUSED_TRAJECTORY', '独立试玩复用了同一条轨迹');
      }
      if (run.stopReason === 'interrupted' || run.captureError) fail(run.personaId, 'INTERRUPTED', '采集或观察中断，不能计为玩家放弃');
    }
  }
  const reviewsDir = join(dir, 'reviews');
  const files = reviewFile ? [resolve(reviewFile)] : existsSync(reviewsDir)
    ? readdirSync(reviewsDir).filter(name => name.endsWith('.json')).sort().map(name => join(reviewsDir, name)) : [];
  const results = [];
  for (const file of files) {
    const review = readJson(file);
    const personaId = review?.personaId;
    const checked = personas.validatePersonaReview(review);
    const capture = captures.get(personaId);
    const errors = [...checked.issues];
    if (capture) errors.push(...auditReview(review, capture, trialFor(options, panel, personaId), fork, personas));
    else errors.push({ code: 'NO_CAPTURE', severity: 'error', personaId, message: '评语缺少本阶段的可核实采集' });
    if (capture && (panel.protocol || review.execution)) {
      try {
        const execution = review.execution ?? {};
        const { runtime, usage } = receipt(execution, panel.protocol?.roles.review);
        const run = runs.find(r => r.personaId === personaId);
        Object.assign(run, { reviewRuntime: runtime, reviewUsage: usage, reviewMs: execution.controllerMs,
          reviewControllerDigest: execution.controllerDigest });
      } catch (error) {
        errors.push({ code: 'INVALID_REVIEW_RUNTIME', severity: 'error', personaId, message: error.message });
      }
    }
    if (results.some(r => r.personaId === personaId)) fail(personaId, 'DUPLICATE_PERSONA_REVIEW', '同轮重复交卷');
    issues.push(...errors);
    results.push({ ...checked, personaId, file, issues: errors });
  }
  for (const result of results) {
    result.valid = !issues.some(i => i.severity === 'error' && i.personaId === result.personaId);
  }
  const ok = results.length > 0 && !issues.some(i => i.severity === 'error');
  return { panel, dir, personas, runs, results, issues, captures, fork, phase, round, ok };
}

export async function validatePanelReviews(options) {
  const { ok, results, issues, runs } = await assess(options);
  return { ok, count: results.length, results, issues, runs };
}

export async function aggregateAndRenderPersonaPanel(options) {
  const { panel, dir, personas, runs, results, issues, captures, fork, phase, round } = await assess(options);
  assertCurrent(panel);
  const reviews = results.filter(r => r.valid).map(r => r.normalized);
  const aggregate = personas.aggregatePersonaPanel({ genreId: panel.genreId, reviews,
    slots: panel.roster.map(s => ({ personaId: s.personaId, weight: s.originalWeight, tier: s.tier })),
    roster: panel.roster.map(r => r.personaId) });
  const reviewsByPersona = Object.fromEntries(reviews.map(r => [r.personaId, r]));
  const errors = issues.filter(i => i.severity === 'error');
  const report = { ...aggregate, panelId: panel.panelId, conditions: panel.conditions, roster: panel.roster, phase, round, runs,
    protocol: panel.protocol, scope: ['quick', 'focused'].includes(panel.protocol?.mode) ? 'targeted' : 'panel',
    reviewsByPersona, ...describePanel(panel, aggregate, runs, reviewsByPersona), submitted: results.length,
    validationIssues: [...aggregate.validationIssues, ...errors], valid: aggregate.valid && !errors.length,
    ...(fork && { fork }) };
  report.feedback = buildFeedback(report);
  if (panel.protocol) applyAnalysis(report, dir, buildFeedback);
  report.timing = summarizeTimings(report);
  const domainsMeta = Object.fromEntries(personas.EVALUATION_DOMAINS.map(d => [d.id, d]));
  const personasMeta = Object.fromEntries(personas.PERSONA_CATALOG.map(({ id, zhName }) => [id, { id, zhName }]));
  const mediaByPersona = Object.fromEntries([...captures].map(([id, c]) => [id, c.media]));
  const payload = { panel, report, domainsMeta, personasMeta, mediaByPersona };
  const template = readFileSync(join(import.meta.dirname, 'persona-panel.html'), 'utf8');
  const reportPath = join(dir, 'report.json');
  const htmlPath = join(dir, 'report.html');
  mkdirSync(dir, { recursive: true });
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  writeFileSync(htmlPath, template.replace('/*PAYLOAD*/', () => JSON.stringify(payload).replaceAll('<', '\\u003c')));
  return { panelDir: resolve(options.panelDir), reportPath, htmlPath, report };
}

const usage = `node scripts/play-evidence/persona-panel.mjs COMMAND
list-genres | list-personas [--multiplayer]
init --genre ID [--preset fast|standard|full] [--include a,b] [--label NAME] [--run-dir DIR] [--out DIR]
     [--build ID --platform ID --scenario ID --seed ID --model ID --prompt ID] [--exclude DOMAIN_REASONS.json]
     [--mode quick|focused|full --focus TEXT --personas a,b --roles FILE --budget N --concurrency N --clock FILE --view raw|grid|zoom --plan FILE]
live PANEL_DIR --url LOCAL_URL [--controller JS] [--personas a,b] [--guide FILE] [--round N] [--budget N] [--concurrency N] [--channel msedge] [--timeout-ms MS]
review PANEL_DIR [--phase blind|guided] [--round N] [--persona ID] [--controller JS] [--timeout-ms MS] [--fork FILE]
analyze PANEL_DIR [--phase blind|guided] [--round N] [--controller JS] [--timeout-ms MS] [--fork FILE]
${regressionUsage}
${retestUsage}
attach-run PANEL_DIR --persona ID (--run-dir DIR | --playtest-record FILE)
validate PANEL_DIR [REVIEW_JSON] [--phase shared|blind|guided] [--round N] [--fork FILE]
aggregate PANEL_DIR [--phase shared|blind|guided] [--round N] [--fork FILE]
${forkUsage}
${studyUsage}`;

function argsFor(args, keys, min, max = min) {
  const options = Object.fromEntries(keys.map(key => [key, { type: 'string' }]));
  const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
  if (positionals.length < min || positionals.length > max) throw new Error(usage);
  return /** @type {const} */ ([values, ...positionals]);
}

async function main(command, args) {
  if (!command || command === '--help') { console.log(usage); return; }
  if (command === 'fork') return runForkCommand(args);
  if (command === 'regress') {
    const report = await runRegressionCommand(args);
    if (!report.ok) process.exitCode = 1;
    return report;
  }
  if (command === 'retest') return runRetestCommand(args);
  if (['freeze', 'reveal', 'repeat', 'compare'].includes(command)) return runStudyCommand(command, args);
  if (command === 'list-personas' || command === 'list-genres') {
    const personas = await loadPersonasModule();
    if (command === 'list-genres') return personas.GENRE_AUDIENCE_MIXES.map(g => ({ id: g.id, zhName: g.zhName,
      slotCount: g.slots.length, defaultNotApplicableDomains: g.defaultNotApplicableDomains }));
    const { values } = parseArgs({ args, options: { multiplayer: { type: 'boolean' } } });
    return personas.listPersonaProfiles({ includeMultiplayer: values.multiplayer }).map(({ id, zhName, scope, empiricalBasis }) =>
      ({ id, zhName, scope, empiricalBasis }));
  }
  if (command === 'init') {
    const [v] = argsFor(args, ['genre', 'preset', 'include', 'label', 'run-dir', 'out', 'exclude', ...conditionKeys,
      'mode', 'focus', 'personas', 'roles', 'budget', 'concurrency', 'clock', 'view', 'plan'], 0);
    return initPersonaPanel({ genreId: v.genre, preset: v.preset, includePersonas: v.include?.split(','), label: v.label,
      plan: v.plan && readJson(v.plan),
      mode: v.mode, focus: v.focus, view: v.view, personaIds: v.personas?.split(','), roles: v.roles && readJson(v.roles), clock: v.clock && readJson(v.clock),
      budget: v.budget === undefined ? undefined : Number(v.budget), concurrency: v.concurrency === undefined ? undefined : Number(v.concurrency),
      sharedRunDir: v['run-dir'], outRoot: v.out, conditions: v, notApplicable: v.exclude && readJson(v.exclude) });
  }
  if (command === 'live') {
    const [v, panelDir] = argsFor(args, ['url', 'controller', 'personas', 'guide', 'round', 'channel', 'budget', 'timeout-ms', 'concurrency'], 1);
    const panel = openPanel(panelDir);
    assertCurrent(panel);
    const { runLivePanel } = await import('./persona-live.mjs');
    const controller = v.controller ?? [join(import.meta.dirname, 'persona-inbox.mjs'), resolve(panelDir, 'controllers')];
    const round = Number(v.round ?? 1);
    const personas = v.personas?.split(',') ?? panel.roster.map(r => r.personaId);
    for (const personaId of personas) {
      const trial = trialFor({ panelDir, phase: 'blind', round }, panel, personaId);
      if (existsSync(trial.pointer)) throw new Error('此轮次已有盲玩记录');
    }
    const packets = new Map();
    const start = performance.now();
    const sessions = await runLivePanel({ panelDir: resolve(panelDir), controller, personas, url: v.url, round,
      onSession: session => packets.set(session.sessionId, attachPersonaRun({ panelDir, ...session })),
      channel: v.channel, budget: v.budget === undefined ? undefined : Number(v.budget), guide: v.guide,
      concurrency: v.concurrency === undefined ? undefined : Number(v.concurrency), controllerTimeoutMs: Number(v['timeout-ms'] ?? 300000) });
    if (sessions.some(s => s.error || s.stopReason === 'interrupted')) process.exitCode = 1;
    return { durationMs: Math.round(performance.now() - start), sessions, packets: sessions.map(s => packets.get(s.sessionId)) };
  }
  if (command === 'review' || command === 'analyze') {
    const [v, panelDir] = argsFor(args, ['controller', 'timeout-ms', 'phase', 'round', 'fork', ...(command === 'review' ? ['persona'] : [])], 1);
    const timeout = Number(v['timeout-ms'] ?? 300000);
    const options = { panelDir, phase: v.phase ?? 'blind', round: Number(v.round ?? 1), forkFile: v.fork };
    const panel = openPanel(panelDir);
    if (!panel.protocol || !['blind', 'guided'].includes(options.phase) || !Number.isSafeInteger(timeout) || timeout < 1 || timeout > 2147483647) {
      throw new Error('分档评审需要独立模式、blind/guided 阶段和正整数超时');
    }
    const commandLine = v.controller ? [resolve(v.controller)] : [join(import.meta.dirname, 'persona-inbox.mjs'), resolve(panelDir, 'controllers')];
    if (command === 'review') {
      const files = await runReview({ ...await assess(options), panelDir }, commandLine, timeout, v.persona);
      const { ok, issues } = await validatePanelReviews(options);
      if (!ok) process.exitCode = 1;
      return { ok, files, issues };
    }
    const { report } = await aggregateAndRenderPersonaPanel(options);
    const file = await runAnalysis(report, trialDirectory(resolve(panelDir), options.phase, options.round), commandLine, timeout);
    const { reportPath, htmlPath } = await aggregateAndRenderPersonaPanel(options);
    return { file, reportPath, htmlPath };
  }
  if (command === 'attach-run') {
    const [v, panelDir] = argsFor(args, ['persona', 'run-dir', 'playtest-record'], 1);
    return attachPersonaRun({ panelDir, personaId: v.persona, runDir: v['run-dir'], playtestRecordPath: v['playtest-record'] });
  }
  if (command === 'aggregate' || command === 'validate') {
    const [v, panelDir, reviewFile] = argsFor(args, ['phase', 'round', 'fork'], 1, command === 'validate' ? 2 : 1);
    const options = { panelDir, reviewFile, phase: v.phase, round: Number(v.round ?? 1), forkFile: v.fork };
    if (command === 'validate') {
      const result = await validatePanelReviews(options);
      if (!result.ok) process.exitCode = 1;
      return result;
    }
    const { report, reportPath, htmlPath } = await aggregateAndRenderPersonaPanel(options);
    if (!report.valid) process.exitCode = 1;
    return { reportPath, htmlPath, valid: report.valid, counts: report.counts, overallCoverageRatio: report.overallCoverageRatio,
      scope: report.scope, tasks: report.feedback.tasks.length, protected: report.feedback.protect.length, timing: report.timing,
      issues: report.validationIssues, divergenceAlerts: report.divergenceAlerts.length, vetoAlerts: report.vetoAlerts.length };
  }
  throw new Error(usage);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv[2], process.argv.slice(3)).then(result => {
    if (result !== undefined) console.log(JSON.stringify(result, null, 2));
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
