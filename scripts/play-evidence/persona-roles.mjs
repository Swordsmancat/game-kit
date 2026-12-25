import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readJson, saveJson } from './evidence.mjs';
import { digest } from './persona-evidence.mjs';
import { startController } from './persona-live.mjs';
import { receipt, validateAnalysis } from './persona-protocol.mjs';

// Separate processes and scoped requests: reviews cannot influence future play,
// and the analyst can only annotate evidence, never rewrite an input or a score.
async function ask(command, timeout, request) {
  const agent = startController(command, timeout);
  try {
    const start = performance.now();
    const response = await agent.ask({ ...request, requestId: randomUUID() });
    const { runtime, usage } = receipt(response, request.requested);
    const controllerMs = Math.round(performance.now() - start);
    return { result: response.result, runtime, usage, controllerMs, controllerDigest: digest(readFileSync(command[0])) };
  } finally {
    await agent.close();
  }
}

export async function runReview({ panel, panelDir, phase, round, dir, captures, runs, fork, issues }, command, timeout, personaId) {
  if (issues.length || !runs.length) throw new Error('请先处理未封存或无效的采集与评语');
  const selected = runs.filter(run => !personaId || run.personaId === personaId);
  if (!selected.length) throw new Error('指定画像没有独立采集');
  const files = selected.map(run => join(dir, 'reviews', `${run.personaId}.json`));
  if (files.some(file => existsSync(file))) throw new Error('评语已存在，不覆盖；可用 --persona 单独补缺');
  const jobs = selected.entries();
  async function worker() {
    for (const [index, run] of jobs) {
      const id = run.personaId;
      const packet = readJson(join(dir, 'packets', `${id}.json`));
      const brief = readJson(join(panelDir, 'briefs', `${id}.json`));
      const { reviewTemplate, steps, decisions, stopReason, stopDetail } = packet;
      const capture = captures.get(id);
      // Source paths were checked when re-opening the sealed capture, not supplied by the reviewer.
      const media = { frames: Object.fromEntries(Object.entries(capture.media.frames).map(([frame, path]) =>
        [frame, resolve(dir, decodeURIComponent(path))])) };
      const result = await ask(command, timeout, { role: 'review', requested: panel.protocol.roles.review,
        personaId: id, round, phase, focus: panel.protocol.focus, persona: brief.persona, domains: brief.domains,
        barsScale: brief.barsScale, steps, decisions, stopReason, stopDetail, reviewTemplate, media, fork });
      const patch = result.result;
      if (!patch?.domains || typeof patch.domains !== 'object' || Array.isArray(patch.domains) || !patch.facts || !patch.verdict ||
          Object.keys(patch).some(k => !['domains', 'facts', 'verdict', 'vetoTriggered', 'vetoChecks'].includes(k))) {
        throw new Error('评审只回填 domains、facts、verdict 及可选的 vetoTriggered、vetoChecks');
      }
      const { result: _, ...execution } = result;
      saveJson(files[index], { ...reviewTemplate, ...patch, domains: { ...reviewTemplate.domains, ...patch.domains }, execution });
    }
  }
  const done = await Promise.allSettled(Array.from({ length: Math.min(panel.protocol.concurrency, selected.length) }, worker));
  const failed = done.find(r => r.status === 'rejected');
  if (failed) throw failed.reason;
  return files;
}

function analysisInput(report) {
  const { panelId, phase, round, conditions, protocol, runs, reviewsByPersona, fork } = report;
  return digest(JSON.stringify({ panelId, phase, round, conditions, protocol, runs, reviewsByPersona, fork }));
}

export async function runAnalysis(report, dir, command, timeout) {
  if (!report.valid || report.rosterMissing.length) throw new Error('独立评审未完成，不能进入综合分析');
  const path = join(dir, 'analysis.json');
  if (existsSync(path)) throw new Error('本轮已有分析，不覆盖');
  const { phase, round, protocol, feedback, runs, reviewsByPersona, fork, timing } = report;
  const response = await ask(command, timeout, { role: 'analysis', phase, round, requested: protocol.roles.analysis,
    focus: protocol.focus, checks: protocol.checks, feedback, runs, reviewsByPersona, fork, timing, evidenceDir: dir });
  const { runtime, usage, result, controllerMs, controllerDigest } = response;
  const input = { ...result, runtime, usage };
  validateAnalysis(input, report);
  const record = { input, controllerMs, controllerDigest, source: analysisInput(report) };
  saveJson(path, { ...record, seal: digest(JSON.stringify(record)) });
  return path;
}

export function applyAnalysis(report, dir, buildFeedback) {
  const file = join(dir, 'analysis.json');
  if (!existsSync(file)) return;
  const { seal, ...record } = readJson(file);
  const { input, controllerMs, controllerDigest, source } = record;
  if (seal !== digest(JSON.stringify(record)) || source !== analysisInput(report)) throw new Error('分析与本轮录制、评语或规则分叉不一致');
  validateAnalysis(input, report);
  report.analysisRuntime = input.runtime;
  report.analysisUsage = input.usage;
  report.analysisMs = controllerMs;
  report.analysisControllerDigest = controllerDigest;
  report.adjudications = input.adjudications;
  report.analysis = input.summary;
  report.assessments = input.assessments?.map(row => {
    const { kind, criterion } = report.protocol.checks.find(c => c.id === row.id);
    return { ...row, kind, criterion };
  });
  report.feedback = buildFeedback(report);
  for (const task of report.feedback.tasks) {
    const recommendation = input.recommendations.find(r => r.id === task.id);
    if (recommendation) Object.assign(task, recommendation, { reviewed: true });
  }
}
