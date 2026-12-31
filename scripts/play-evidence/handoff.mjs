import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { analyzeDecision } from './decision.mjs';
import { analyzeFunLab } from './fun-lab.mjs';
import { analyzeFunStudy } from './fun-study.mjs';
import { analyzeReadability } from './readability.mjs';
import { digest } from './measurements.mjs';

export const diagnosticOptions = {
  readability: { type: 'string', multiple: true },
  'decision-samples': { type: 'string', multiple: true },
  'fun-lab': { type: 'string', multiple: true },
};

// A matching receipt proves which recording accepted these bytes. It does not
// independently establish the project's target bindings, cues or counterfactuals.
function associate({ game, measurement }, kind, sha256, context) {
  if (!context?.pair) return { status: 'unbound', reason: '无独立核对的录制对，仅按所交测量复算。' };
  if (game && game !== context.game) return { status: 'mismatch', reason: '游戏 ID 不匹配。' };
  if (!measurement) return { status: 'unbound', reason: '无录制回执，构建名和场景名不能证明同次。' };
  if (game !== context.game || measurement.project !== (context.project ?? null)) {
    return { status: 'mismatch', reason: '测量项目与录制不符。' };
  }
  let side = null;
  for (const [index, capture] of context.pair.captures.entries()) {
    for (const receipt of capture.measurements ?? []) {
      if (receipt.id !== measurement.id) continue;
      if (side !== null || !measurement.id || receipt.kind !== kind || receipt.project !== measurement.project ||
          !Number.isSafeInteger(measurement.generation) || receipt.generation !== measurement.generation || receipt.sha256 !== sha256) {
        return { status: 'mismatch', reason: '重复回执、代次或输入摘要不符。' };
      }
      side = index;
    }
  }
  if (side === null) return { status: 'mismatch', reason: '本次录制未封存这份测量。' };
  return { status: 'recorded-input', side: side ? 'B' : 'A', generation: measurement.generation,
    timelineSha256: context.pair.captures[side].checksums['timeline.json'], reason: '仅核实同次提交，未核实测量语义。' };
}

// Use one witness per problem, not a second copy of the per-frame trace.
function trackBrief(track, durationMs) {
  const { id, scene, mode, complete, viewport, summary, risks, events, layout, anchorMs, sampling, interruption } = track;
  const examples = new Map();
  function note(type, ms, facts) {
    if (examples.has(type) && examples.get(type).ms <= ms) return;
    const recordingMs = Number.isFinite(anchorMs) && anchorMs >= 0 && anchorMs + ms <= durationMs ? anchorMs + ms : null;
    examples.set(type, { type, ms, recordingMs, ...facts });
  }
  for (const event of events) {
    if (event.status === 'sampled' && event.visibleAfterDueFrames) continue;
    const type = event.status === 'sampled' ? 'notVisibleAfterDue' : event.status;
    const refusal = type === 'refused' && layout?.find(row => row.kind === 'refused' && row.event === event.id);
    note(type, refusal ? refusal.ms : event.ms, { event: event.id, target: event.target, reason: event.reason,
      timeSource: refusal ? 'layout' : 'due' });
  }
  for (const [type, list] of Object.entries(risks)) {
    const first = list[0];
    if (!first) continue;
    const { ms, label, labels, event, generation, target, expected, actual, coveredRatio } = first;
    note(type, ms, { label, labels, event, generation, target, expected, actual, coveredRatio, timeSource: 'frame' });
  }
  let peak = null;
  for (const { ms, label, coveredRatio } of risks.blocked) {
    if (!peak || peak.coveredRatio < coveredRatio) peak = { ms, label, coveredRatio };
  }
  return { id, scene, mode, complete, viewport, summary, sampling, interruption, peakBlock: peak,
    examples: [...examples.values()].sort((a, b) => a.ms - b.ms) };
}

function readabilityBrief(report, durationMs) {
  const tracks = report.tracks.map(track => trackBrief(track, durationMs));
  const byScene = new Map(report.scenes.map(row => [row.scene, row]));
  for (const track of tracks) {
    const scene = byScene.get(track.scene);
    if (scene.expected !== 'same' || scene.outcome !== 'same') continue;
    for (const example of track.examples) {
      if (!example.event) continue;
      for (const other of report.tracks) {
        if (other.scene !== track.scene || other.id === track.id) continue;
        const match = other.events.find(event => event.id === example.event);
        if (match?.visibleAfterDueFrames && !match.wrongTarget && !match.unknownBinding) {
          example.visibleIn = other.id;
          break;
        }
      }
    }
  }
  return { scenes: report.scenes, tracks,
    limit: '项目提供的投影，轨迹毫秒不是原片时间。外框相交不等于字形不可读；未采到不能推断布局拒绝。' };
}

function policyBrief(policy) {
  if (!policy) return null;
  const { met, totalCost, totalValue, gain } = policy;
  return { met, totalCost, totalValue, gain };
}

function sampleBrief(sample) {
  const { id, status, reasons, situations, common, fixed, visible, oracle, recovery, reversals } = sample;
  const first = visible && fixed ? visible.choices.findIndex((choice, i) => choice.action !== fixed.choices[i].action) : -1;
  const branch = value => value && ({ action: value.action, cost: value.cost, won: value.won, advanced: value.advanced });
  return { id, status, situations: situations.length, gap: reasons[0] ?? null,
    commonCount: common?.length ?? null, commonExample: common?.[0] ?? null, reversal: reversals?.[0] ?? null,
    fixed: policyBrief(fixed), visible: policyBrief(visible), oracle: policyBrief(oracle),
    firstSwitch: first === -1 ? null : { situation: visible.choices[first].situation,
      fixed: fixed.choices[first].action, visible: visible.choices[first].action },
    recovery: recovery && { comparable: recovery.comparable, recovered: recovery.recovered, reasons: recovery.reasons,
      keep: branch(recovery.keep), switch: branch(recovery.switch), bypass: branch(recovery.bypass) } };
}

function decisionBrief(report) {
  const { metric, direction, threshold } = report.objective;
  const groups = new Map(report.cohorts.map(counts => [counts.cohort, { counts, examples: [], seen: new Set() }]));
  for (const sample of report.samples) {
    const group = groups.get(sample.cohort);
    const categories = [sample.visible?.gain?.kind ?? sample.status];
    if (sample.common?.length) categories.push('common');
    if (sample.reversals?.length) categories.push('reversal');
    if (sample.recovery) categories.push(`recovery:${sample.recovery.recovered}`);
    if (categories.some(key => !group.seen.has(key))) {
      for (const key of categories) group.seen.add(key);
      group.examples.push(sampleBrief(sample));
    }
  }
  return { objective: { metric, direction, threshold }, budget: report.budget, costUnit: report.costUnit,
    actions: report.actions, cohorts: Array.from(groups.values(), ({ counts, examples }) => ({ counts, examples })),
    limit: '只按所交局面、可见线索和预算复算；不证明玩家会主动发现。未抵达、不可比和未知不算零收益。' };
}

function funBrief(report, duration) {
  const { target, clock, windowMs, minDefeats, objective, cohorts, findings, limit } = report;
  const selected = new Set(report.representativeIds);
  const contrasts = ['growth', 'combo', 'contribution'].map(kind => {
    const { comparable, incomparable, pairs } = report[kind];
    const examples = [], seen = new Set();
    for (const pair of pairs) {
      if (pair.status === 'comparable' && !pair.representative) continue;
      const key = JSON.stringify([pair.cohort, pair.control, pair.behavior, pair.outcome, pair.gain == null ? null : Math.sign(pair.gain)]);
      if (seen.has(key)) continue;
      seen.add(key);
      const { before, after, reasons, gained, lost, gain, outcome, behavior, delta, control } = pair;
      examples.push({ before, after, reasons, gained, lost, gain, outcome, behavior, delta, control });
    }
    return { kind, comparable, incomparable, examples };
  });
  const examples = report.runs.filter(row => selected.has(row.id));
  for (const row of examples) {
    const first = row.payoff.firstPayoff;
    if (first) first.recordingMs = row.anchorMs + row.durationMs <= duration ? row.anchorMs + first.ms : null;
  }
  const { control, readyPredicate, opportunityUnit, footageOnly } = report;
  return { target, clock, windowMs, minDefeats, objective, cohorts, contrasts, findings, examples, limit,
    transformations: report.transformations.flatMap(t => t.cases),
    control, readyPredicate, opportunityUnit, footageOnly };
}

function summarize(path, kind, analyzerSha256, context) {
  const bytes = readFileSync(path);
  const data = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  if (!data || data.cohorts || data.scenes) throw new Error('交接须提供原始测量，不能传分析报告');
  if (data.game !== undefined && (typeof data.game !== 'string' || !data.game.trim())) throw new Error('game 须为非空字符串');
  const sha256 = digest(bytes);
  const association = associate(data, kind, sha256, context);
  const duration = association.status === 'recorded-input'
    ? context.pair.captures[association.side === 'A' ? 0 : 1].durationMs : undefined;
  const brief = kind === 'fun-lab' ? funBrief(analyzeFunLab(data), duration)
    : kind === 'readability' ? readabilityBrief(analyzeReadability(data), duration) : decisionBrief(analyzeDecision(data));
  return { kind, file: basename(path), sha256, analyzerSha256, game: data.game ?? null, build: data.build, association, ...brief };
}

export function diagnosticHandoff(args, context) {
  const { intent, action, expect, counterexample } = args;
  const diagnostics = [];
  for (const key of Object.keys(diagnosticOptions)) {
    const paths = args[key];
    if (!paths?.length) continue;
    const kind = key === 'decision-samples' ? 'decision' : key;
    const source = readFileSync(new URL(`./${kind}.mjs`, import.meta.url));
    const version = kind === 'fun-lab'
      ? digest(Buffer.concat([source, ...['./fun-trace.mjs', './fun-build.mjs', '../../packages/sim-tools/src/experience/buildTransformationRuntime.mjs']
        .map(path => readFileSync(new URL(path, import.meta.url)))])) : digest(source);
    for (const path of paths) diagnostics.push(summarize(path, kind, version, context));
  }
  if (!diagnostics.length) throw new Error('handoff 需要 --readability、--decision-samples 或 --fun-lab 原始测量');
  return { intent, action, expect, counterexample, diagnostics };
}

// Treat all supplied strings as text, never links or HTML in the portable brief.
const plain = value => String(value).replace(/[\r\n\t]/g, ' ').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/[\\`*_{}[\]()#!|~]/g, '\\$&');
const time = ms => Number(ms.toFixed(2));
export function handoffMarkdown(handoff) {
  const lines = ['# 诊断交接', '', '以下是项目提供的测量与离线复算，不是同版验收或真人评价。'];
  for (const [key, label] of [['intent', '意图'], ['action', '操作'], ['expect', '预期'], ['counterexample', '反例']]) {
    lines.push(`- ${label}：${plain(handoff[key] ?? '未声明')}`);
  }
  for (const item of handoff.diagnostics) {
    lines.push('', `## ${item.kind} · ${plain(item.file)}`, '',
      `项目：${plain(item.game ?? '未声明')}，构建声明：${plain(item.build)}。${item.association.reason}`, '',
      `输入 SHA-256：\`${item.sha256}\`，分析器：\`${item.analyzerSha256}\`。`, '', item.limit, '');
    if (item.kind === 'fun-lab') {
      lines.push(`目标「${plain(item.target)}」，${item.clock} 时钟；` +
        (item.windowMs ? `${item.windowMs} ms 内至少清除 ${item.minDefeats} 个独立实体。` : '未设清场实验。'), '');
      if (!item.footageOnly) lines.push(`控制方 ${item.control}，成型条件「${plain(item.readyPredicate ?? '未声明')}」，机会单位「${plain(item.opportunityUnit ?? '未声明')}」。`, '');
      for (const c of item.cohorts) {
        if (item.footageOnly) {
          lines.push(`- ${plain(c.cohort)} 画面采样，同机位 ${c.visual}/${c.staged}。`);
          continue;
        }
        lines.push(`- ${c.source} / ${plain(c.cohort)}：开局 ${c.started}，中断 ${c.interrupted}，完整 ${c.completed}，抵达 ${c.reached}，成型 ${c.formed}，有机会 ${c.withChance}，触发 ${c.withTrigger}，兑现 ${c.withPayoff} 局。` +
          `风险集合 ${c.risk}，记录机会 ${c.chances} 次，触发 ${c.used}，受阻 ${c.blocked}，兑现 ${c.paid}。` +
          (c.withPostPayoffOpportunity ? `首次兑现后严格晚于该刻的机会 ${c.postPayoffOpportunities} 次，涉及 ${c.withPostPayoffOpportunity} 局。` : '') +
          (item.control === 'player' ? `可操作未用 ${c.actionableUnused} 次。` : '') +
          (item.windowMs ? `成型后爆发 ${c.withBurst} 局，目标链爆发 ${c.withAttributedBurst} 局，` : '') +
          `三阶段同机位 ${c.visual}/${c.staged}。`);
      }
      for (const row of item.examples) {
        const first = row.payoff.firstPayoff, peak = row.domination?.attributed.peak;
        const changes = row.evolution.transitions.map(t => `${t.from}→${t.to} 路径 +${t.gained.count}/−${t.lost.count}，画面 ${t.visual.meanRgbDelta?.toFixed(2) ?? t.visual.status}`);
        const { unused, ineffective, longestGap } = row.payoff;
        if (item.footageOnly) {
          lines.push(`- ${plain(row.id)} ${changes.join('，')}`);
          continue;
        }
        lines.push(`- ${plain(row.id)}：` + (first ? `首次兑现 ${time(first.ms)} ms（${plain(first.chain.join(' → '))}）` : '未见兑现') +
          (first?.recordingMs != null ? `；原片约 ${time(first.recordingMs)} ms` : '') +
          (unused ? `；未触发机会 ${time(unused.ms)} ms` : '') + (ineffective ? `；未兑现机会 ${time(ineffective.ms)} ms` : '') +
          (row.payoff.postPayoff ? `；首次兑现后严格晚于该刻的独立机会 ${row.payoff.postPayoff.opportunities} 次` : '') +
          (row.complete && row.reached ? `；最长无新兑现 ${time(longestGap.fromMs)}–${time(longestGap.toMs)} ms` : '') +
          (peak ? `；目标链峰值 ${peak.count}，${time(peak.fromMs)}–${time(peak.toMs)} ms` : '') +
          (changes.length ? `；${changes.join('；')}` : ''));
      }
      const titles = { growth: '力量成长', combo: '组合涌现', contribution: '玩家贡献' };
      for (const row of item.footageOnly ? [] : item.contrasts) {
        lines.push(`- ${titles[row.kind]}：可比 ${row.comparable}，不可比 ${row.incomparable}`);
        for (const p of row.examples) {
          const path = p.gained?.example ?? p.lost?.example;
          lines.push(`  - ${plain(p.before)} → ${plain(p.after)}：` + (p.reasons ? plain(p.reasons.join('；')) :
            `路径 +${p.gained.count}/−${p.lost.count}（${p.behavior}），清除差 ${p.delta.defeats}，战果 ${p.outcome}` +
            (p.gain == null ? '' : `，${plain(item.objective.metric)} 改善 ${p.gain}`) +
            (path ? `；${p.gained.example ? '新增' : '失去'} ${plain(path.chain.join(' → '))} @ ${time(path.ms)} ms` : '')));
        }
      }
      for (const { ids, detail } of item.transformations ?? []) {
        lines.push(`- 构筑对照 ${plain(ids.join(' / '))}　` + (detail.reason ??
          `${plain(detail.action)} 相对 ${plain(detail.reference)} 的净收益 ${detail.beforeValue} → ${detail.afterValue}，${plain(detail.categories.join('、'))}`));
      }
      for (const row of item.findings) lines.push(`- ${plain(row.id)}${row.run ? ` / ${plain(row.run)}` : ''}：${row.next}`);
    } else if (item.kind === 'readability') {
      for (const track of item.tracks) {
        const s = track.summary;
        lines.push(`- ${plain(track.scene)} / ${plain(track.id)}（${plain(track.mode)}，${track.viewport.width}×${track.viewport.height}）：` +
          `${s.visibleAfterDue}/${s.expected} 应显后采到可见框；未采到 ${s.missed}，缺证 ${s.uncovered}，明确拒绝 ${s.refused ?? 0}，未采到的合并 ${s.merged ?? 0}。` +
          (track.complete ? '' : '采样未完成。'));
        for (const row of track.examples) {
          const where = row.event ?? row.label ?? row.labels?.join('/') ?? '';
          lines.push(`  - ${row.type} · ${plain(where)} · ${row.timeSource} ${time(row.ms)} ms` +
            (row.reason ? ` · ${plain(row.reason)}` : '') + (row.visibleIn ? ` · 对照 ${plain(row.visibleIn)} 有可见框` : ''));
        }
        if (track.peakBlock) lines.push(`  - 遮挡峰值 ${Number((track.peakBlock.coveredRatio * 100).toFixed(2))}% · ${plain(track.peakBlock.label)} · ${time(track.peakBlock.ms)} ms`);
      }
    } else {
      const { metric, direction, threshold } = item.objective;
      lines.push(`目标 ${plain(metric)} ${direction === 'min' ? '≤' : '≥'} ${threshold}，每局面预算 ${item.budget} ${plain(item.costUnit ?? '投入单位')}。`, '');
      for (const { counts: c, examples } of item.cohorts) {
        lines.push(`- ${plain(c.cohort)}：开局 ${c.started}，未抵达 ${c.unreached}，不可比 ${c.incomparable}，可比 ${c.comparable}，有共同解 ${c.withCommon}。` +
          `线索可比 ${c.visibleComparable}，多达标 ${c.withVisibleGain}，同目标省投入 ${c.withVisibleCostSaving}。`);
        for (const row of examples) {
          const gain = row.visible?.gain;
          const switched = row.firstSwitch;
          lines.push(`  - ${plain(row.id)}：` + (gain ? `达标 ${row.fixed.met} → ${row.visible.met}/${row.situations}，目标改善 ${gain.value}，节省 ${gain.cost}` : plain(row.gap ?? '无可比策略')) +
            (switched ? `；${plain(switched.situation)}：${plain(switched.fixed)} → ${plain(switched.visible)}` : '') +
            (row.commonExample ? `；共同解操作「${plain(row.commonExample.action)}」` : '') +
            (row.recovery ? `；再战恢复 ${row.recovery.recovered === null ? '未知' : row.recovery.recovered ? '是' : '否'}` : ''));
        }
      }
    }
  }
  lines.push('', '复查：按文件名与摘要定位原始 JSON，在框架根运行 `node scripts/play-evidence/index.mjs <类型> 原输入.json`，类型见各节标题。按轨迹、事件或样本 ID 核对；更换构建后重新取证。', '');
  return lines.join('\n');
}

// A study spans runs and builds and cannot stand in for a same-recording receipt.
export function studyHandoff(path, { plan, trace = [], focus, prediction: reviewFile } = {}) {
  const parse = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  const bytes = readFileSync(path), input = parse(bytes);
  const traces = new Map(), sources = [];
  const expected = new Set(input.runs?.flatMap(r => r.episodes?.map(e => e.seriesSha256) ?? []));
  for (const file of trace) {
    const content = readFileSync(file), sha256 = digest(content);
    if (!expected.has(sha256) || traces.has(sha256)) throw new Error('轨迹摘要不匹配或重复');
    traces.set(sha256, parse(content));
    sources.push({ file: basename(file), sha256 });
  }
  const saved = plan ? parse(readFileSync(plan)) : undefined;
  if (plan && !saved) throw new Error('独立计划无效');
  const prediction = reviewFile ? parse(readFileSync(reviewFile)) : undefined;
  if (reviewFile && !prediction) throw new Error('预测文件无效');
  const analyzerSha256 = digest(Buffer.concat(['fun-study', 'fun-journey', 'fun-contrasts', 'fun-trajectory', 'fun-trace', 'study-view', 'fun-build',
    'fun-lab', 'fun-variants', 'decision', 'handoff'].map(name => readFileSync(new URL(`./${name}.mjs`, import.meta.url)))
    .concat(readFileSync(new URL('../../packages/sim-tools/src/experience/buildTransformationRuntime.mjs', import.meta.url)))));
  const report = { ...analyzeFunStudy(input, { traces, plan: saved, focus, prediction }), file: basename(path), sha256: digest(bytes),
    analyzerSha256, sources, association: { status: 'unbound', reason: '多局资料未绑定单次录制。' } };
  return { report, markdown: studyMarkdown(report) };
}

const choiceLabels = { notOffered: '未提供', notChosen: '未选', noChance: '无机会', blocked: '全部受阻', unused: '未触发',
  noImpact: '触发未兑现', paidOnce: '首次兑现', paidAgain: '再次兑现', uncovered: '缺证', incomparable: '不可比' };
const windowLabels = { noInvestment: '未投入', closedBeforeInvestment: '投入前已截止', noOpportunity: '投入后无机会',
  lateOpportunity: '机会太晚', unusedOpportunity: '有机会未兑现', latePayoff: '兑现太晚', onTime: '及时兑现', uncovered: '缺证' };

function studyMarkdown(report) {
  const { question, decision, next, branches, gaps, checks, journey } = report;
  const { segment, segmentFeedback, decided } = report;
  const show = value => plain(value == null ? '未知' : typeof value === 'string' ? value : JSON.stringify(value));
  const lines = ['# 整局研究交接', '', `**${plain(decision)}**`, '', plain(question), '',
    `已定事项　${plain(decided.join('、') || '未声明')}。保留项　${plain(report.preserve.join('、') || '未声明')}。`,
    '制作方向仍由主笔依据原例、反例和撤回条件决定。', '',
    next ? `下一项研究先试「${plain(next.nextAction)}」。若${plain(next.stopIf)}，停止这项尝试。` : '暂缓选案，现有观察不足以指定下一项对照。'];
  for (const f of report.feedback.filter(f => f.scope === 'whole_game')) {
    lines.push(`- 整作意见　${show(f.check)} ${show(f.code)}（${show(f.caseId)}），未定位到分支。`);
  }
  if (segment) {
    const { decision: d, actual, review, clips } = segment;
    lines.push('', `## ${plain(segment.build)} · ${plain(segment.rootId)} · ${plain(segment.runId)} · 第 ${d.seq} 步`, '',
      `- 本步真人意见　${segmentFeedback.map(f => `${show(f.check)} ${show(f.code)}（${show(f.caseId)}）`).join('、') || '未定位到本步'}`,
      `- 当时可见　${show(d.visible)}。可选　${show(d.offered)}`,
      review ? `- 选前预测　${show(review.intent)}，拟选 ${show(review.action)}，期待 ${show(review.expected)}。若 ${show(review.disconfirm)} 则撤回。` : '- 未提交选前预测，以下只供事后核查。',
      `- 实际输入　${show(segment.actor)} / ${show(segment.policy)} · ${show(actual.action)}，${actual.accepted ? '已接收' : '被拒绝'}，实扣 ${show(actual.cost)}`,
      `- 本步结果　${show(actual.outcome)} · ${show(actual.milestones)} · ${show(actual.results)}`,
      segment.next ? `- 下一步才出现的局面　${show(segment.next.visible)}。可选　${show(segment.next.offered)}` : `- 本段在此结束，${show(segment.end)}`,
      `- 原件　${show(segment.evidenceRef)}。对应实拍　${clips.length ? show(clips) : '缺失'}`);
    if (segment.alternatives.length) lines.push(`- 同一处的其他输入　${show(segment.alternatives.slice(0, 3))}。`);
    for (const c of checks.filter(c => c.kind === 'choicePayoff')) {
      const row = c.cases.find(r => r.ids[0] === segment.runId && r.detail.stepSeq === d.seq);
      if (!row) continue;
      const p = row.detail;
      const expectation = !review ? '事后复盘' : review.action !== c.action ? '预测未选此项' :
        review.matchesAction ? `选前期待 ${show(review.expected)}` : '实际未采用预测动作';
      lines.push(`- ${show(c.id)} · ${show(c.action)} · ${show(c.scope)}（${expectation}）　${show(c.target)}，${show(p.reason ?? choiceLabels[row.code])}。`);
      if (p.chances !== undefined) {
        lines.push(`  - 机会 ${p.chances}（${show(c.opportunityUnit)}），受阻 ${p.blocked}，用上 ${p.used}，兑现 ${p.paid}。` +
          (p.firstPayoff ? `首次 ${show(p.firstPayoff.chain.join(' → '))}，之后新机会兑现 ${p.postPayoff.paid}。` : '') +
          (p.objective ? `${show(p.objective.metric)} 实收 ${show(p.value)}。` : '') + `原件 ${show(p.sourceRef)}。`);
      }
      for (const h of report.hypotheses.filter(h => h.scope === c.id)) {
        const counter = c.cases.find(r => h.contraryCaseIds.includes(r.caseId));
        lines.push(`  - ${show(h.claim)}　反例 ${counter ? `${show(counter.caseId)} / ${show(counter.ids[0])}，${choiceLabels[counter.code]}` : '未见'}。若推翻则${show(h.onContrary)}。`);
      }
    }
    for (const c of checks.filter(c => c.kind === 'buildJourney')) {
      const path = c.cases.find(row => row.ids.includes(segment.runId));
      if (path) lines.push(`- 同一路线　${show(path.code)}，投入步骤 ${show(path.detail.investments.map(i => i.seq))}，成型 ${show(path.detail.formed)}，首次兑现 ${show(path.detail.payoff)}，再次兑现 ${show(path.detail.reuse)}。`);
    }
  }
  lines.push('', ...gaps.map(gap => `- ${plain(gap)}`), '', '## 支持与反证', '');
  const cases = new Map(checks.flatMap(c => c.cases.map(row => [row.caseId, row])));
  for (const h of report.hypotheses) {
    lines.push(`- ${plain(h.claim)}（${h.basis}，${h.split}，${h.status}）`);
    if (h.coverage) lines.push(`  - 符合 ${h.coverage.observed}/${h.coverage.total}，未知 ${h.coverage.unknown}，预设比例 ${h.coverage.minRate}。`);
    for (const [label, refs] of [['支持', h.caseIds], ['反例', h.contraryCaseIds], ['待查', h.missing]]) {
      if (!refs.length) continue;
      const first = cases.get(refs[0]);
      if (first.detail.fixed) {
        const { fixed, visible, oracle } = first.detail;
        lines.push(`  - ${label} ${plain(first.caseId)}，固定达标 ${fixed.met} 次，按可见信息 ${visible?.met ?? '未知'} 次，全知 ${oracle.met} 次。`);
        continue;
      }
      for (const ref of refs.slice(0, first.detail.parts ? 3 : 1)) {
        const { caseId, ids, detail, code } = cases.get(ref);
        const facts = detail.values?.join(' ↔ ') ?? detail.reason ?? code ?? '缺少判据';
        const relation = detail.parts ? `（${plain(detail.parts.join(' ↔ '))}）` : '';
        lines.push(`  - ${label} ${plain(caseId)}${relation} ${plain(ids.join(' ↔ '))} ${plain(facts)}`);
      }
    }
    lines.push(`  - 若支持则${plain(h.onSupport)}。若推翻则${plain(h.onContrary)}。`);
  }
  lines.push('', '## 原例与覆盖', '');
  for (const [split, group] of Map.groupBy(journey.runs, r => r.split)) {
    const normal = group.filter(r => r.origin === 'normal');
    const interrupted = normal.filter(r => ['cutoff', 'error'].includes(r.end));
    lines.push(`- ${split === 'discovery' ? '发现' : '留出'}组有 ${new Set(normal.map(r => r.rootId)).size} 个普通起点，${normal.length} 条普通路线，` +
      `其中 ${interrupted.length} 条截止或中断。另有 ${group.length - normal.length} 条特设记录。`);
  }
  for (const check of checks.filter(c => c.kind === 'variant')) {
    const cases = check.cases.filter(c => c.status === 'observed');
    const changed = cases.filter(c => c.detail.firstDivergence !== null);
    lines.push(`- ${plain(check.id)} 变体可比 ${cases.length} 组，实际分歧 ${changed.length} 组。` +
      (changed.length ? `首例 ${plain(changed[0].detail.metric)} ${plain(changed[0].detail.values.join(' → '))}。` : ''));
  }
  for (const check of checks.filter(c => c.kind === 'buildTransformation')) {
    const transformation = check.transformation;
    if (!transformation) continue;
    lines.push(`- ${plain(check.id)} 构筑变化 ${transformation.status}：可比 ${transformation.comparablePairs}/${transformation.pairs} 对，未覆盖 ${transformation.uncoveredPairs} 对，分类 ${transformation.findings.length} 项。`);
    for (const finding of transformation.findings.slice(0, 6)) {
      lines.push(`  - ${plain(finding.actionId)}：${plain(finding.category)}（${plain(finding.controlId)} / seed ${plain(finding.seed)}）`);
    }
  }
  for (const check of checks.filter(c => c.kind === 'agency')) {
    const groups = Map.groupBy(check.cases, row => row.code ?? 'uncovered');
    lines.push(`- ${plain(check.id)} 主体与退路：${[...groups].map(([code, rows]) => `${plain(code)} ${rows.length}`).join('，')}。`);
    const first = check.cases.find(row => row.status === 'observed');
    if (first) lines.push(`  - 首例 ${plain(first.caseId)}：主体 ${show(first.detail.actorKind)}，公开选项 ${show(first.detail.offered)}，后续可选窗口 ${show(first.detail.laterChoiceCount)}，提示 ${show(first.detail.prompted)}，奖励声明 ${show(first.detail.reward)}。`);
  }
  for (const check of checks.filter(c => c.kind === 'capability')) {
    const groups = Map.groupBy(check.cases, row => row.code ?? 'uncovered');
    lines.push(`- ${plain(check.id)} 能力对照：${[...groups].map(([code, rows]) => `${plain(code)} ${rows.length}`).join('，')}。`);
  }
  lines.push(`- 进入比较 ${branches.compared} 个分支，排除 ${branches.excluded.length} 条。`);
  for (const a of branches.alternatives.slice(0, 3)) lines.push(`- 已列动作外的达标分支 ${show(a.id)} · ${show(a.action)}，${show(a.metric)} ${a.value}，成本 ${a.cost}。`);
  for (const group of branches.reversals) lines.push(`- ${group.split} · ${plain(group.start)} · ${plain(group.from)} → ${plain(group.action)}，${group.direction} 共 ${group.pairs.length} 对，同一操作条件。`);
  for (const row of branches.orders.slice(0, 3)) lines.push(`- ${row.split} · ${plain(row.pair.join(' → '))} 正序胜 ${row.forward.won}/${row.forward.total}，反序胜 ${row.reverse.won}/${row.reverse.total}，覆盖 ${row.starts} 个起点。`);
  for (const c of checks.filter(c => c.kind === 'choicePayoff')) {
    for (const group of c.groups) {
      const counts = Object.entries(group.counts).map(([key, count]) => `${choiceLabels[key]} ${count}`);
      lines.push(`- ${show(c.id)} · ${c.split} · ${show(group.scenario)} / ${show(group.policy)}，普通首局 ${group.started}，${counts.join('，')}。`);
    }
    if (!c.groups.length) lines.push(`- ${show(c.id)} · 无匹配的普通开局。`);
  }
  for (const c of checks.filter(c => c.kind === 'payoffWindow')) {
    lines.push(`- ${show(c.id)} · ${c.split} · 截止事件 ${show(c.deadline)}（步骤从 0 起）`);
    for (const group of Map.groupBy(c.cases, row => JSON.stringify([row.detail.scenario, row.detail.policy, row.code])).values()) {
      const { detail: d, code, caseId, ids } = group[0];
      const steps = `投入 ${show(d.invest)}，机会 ${show(d.opportunity)}，兑现 ${show(d.payoff)}，截止 ${show(d.deadline)}`;
      lines.push(`  - ${show(d.scenario)} / ${show(d.policy)} · ${windowLabels[code ?? 'uncovered']} ${group.length} 条，` +
        `首例 ${show(caseId)} ${show(ids[0])}，${d.reason ? show(d.reason) : steps}。`);
    }
  }
  for (const c of checks.filter(c => c.kind === 'buildJourney')) {
    for (const [outcome, group] of Map.groupBy(c.cases, row => row.code ?? 'uncovered')) {
      lines.push(`- ${plain(c.id)} · ${outcome} 共 ${group.length} 条，首例 ${plain(group[0].caseId)}。重复兑现只证明发生过。`);
    }
  }
  lines.push('', report.limit, report.association.reason, '', `输入 ${plain(report.file)} \`${report.sha256}\``, '',
    `计划 ${report.planStatus} \`${report.planSha256}\`，分析器 \`${report.analyzerSha256}\`。`, '');
  return lines.join('\n');
}
