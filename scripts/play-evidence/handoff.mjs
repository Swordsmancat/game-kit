import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { analyzeDecision } from './decision.mjs';
import { analyzeFunLab } from './fun-lab.mjs';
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
  const selected = new Set(cohorts.flatMap(row => Object.values(row.examples)));
  const contrasts = ['growth', 'combo', 'contribution'].map(kind => {
    const { comparable, incomparable, pairs } = report[kind];
    const examples = [], seen = new Set();
    for (const pair of pairs) {
      const key = JSON.stringify([pair.cohort, pair.control, pair.behavior, pair.outcome, Math.sign(pair.gain)]);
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
  return { target, clock, windowMs, minDefeats, objective, cohorts, contrasts, findings, examples, limit };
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
      ? digest(Buffer.concat([source, readFileSync(new URL('./fun-trace.mjs', import.meta.url))])) : digest(source);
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
      for (const c of item.cohorts) {
        lines.push(`- ${c.source} / ${plain(c.cohort)}：开局 ${c.started}，中断 ${c.interrupted}，完整 ${c.completed}，抵达 ${c.reached}，成型 ${c.formed}，有机会 ${c.withChance}，触发 ${c.withTrigger}，兑现 ${c.withPayoff} 局。` +
          `机会 ${c.chances} 次，用到 ${c.used}，兑现 ${c.paid}；` +
          (item.windowMs ? `成型后爆发 ${c.withBurst} 局，目标链爆发 ${c.withAttributedBurst} 局，` : '') +
          `三阶段同机位 ${c.visual}/${c.staged}。`);
      }
      for (const row of item.examples) {
        const first = row.payoff.firstPayoff, peak = row.domination?.attributed.peak;
        const changes = row.evolution.transitions.map(t => `${t.from}→${t.to} 路径 +${t.gained.count}/−${t.lost.count}，画面 ${t.visual.meanRgbDelta?.toFixed(2) ?? t.visual.status}`);
        const { unused, ineffective, longestGap } = row.payoff;
        lines.push(`- ${plain(row.id)}：` + (first ? `首次兑现 ${time(first.ms)} ms（${plain(first.chain.join(' → '))}）` : '未见兑现') +
          (first?.recordingMs != null ? `；原片约 ${time(first.recordingMs)} ms` : '') +
          (unused ? `；未触发机会 ${time(unused.ms)} ms` : '') + (ineffective ? `；未兑现机会 ${time(ineffective.ms)} ms` : '') +
          (row.complete && row.reached ? `；最长无新兑现 ${time(longestGap.fromMs)}–${time(longestGap.toMs)} ms` : '') +
          (peak ? `；目标链峰值 ${peak.count}，${time(peak.fromMs)}–${time(peak.toMs)} ms` : '') +
          (changes.length ? `；${changes.join('；')}` : ''));
      }
      const titles = { growth: '力量成长', combo: '组合涌现', contribution: '玩家贡献' };
      for (const row of item.contrasts) {
        lines.push(`- ${titles[row.kind]}：可比 ${row.comparable}，不可比 ${row.incomparable}`);
        for (const p of row.examples) {
          const path = p.gained?.example ?? p.lost?.example;
          lines.push(`  - ${plain(p.before)} → ${plain(p.after)}：` + (p.reasons ? plain(p.reasons.join('；')) :
            `路径 +${p.gained.count}/−${p.lost.count}（${p.behavior}），清除差 ${p.delta.defeats}，战果 ${p.outcome}` +
            (p.gain == null ? '' : `，${plain(item.objective.metric)} 改善 ${p.gain}`) +
            (path ? `；${p.gained.example ? '新增' : '失去'} ${plain(path.chain.join(' → '))} @ ${time(path.ms)} ms` : '')));
        }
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
