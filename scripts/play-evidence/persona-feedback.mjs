import { digest } from './persona-evidence.mjs';

// These are tests of a hypothesis, not instructions to change the game.
const guidance = {
  fault: {
    label: '疑似功能故障', action: '先按原起点和输入复现，独立核对规则、实际回执与可见结果；复现后只修首处偏差。',
    acceptance: '有效操作得到规则约定的结果，无重复触发；未满足条件的对照不触发，再次进入后状态正确。',
    counterexample: '若实际回执正确而只是未被察觉，转查反馈，不判功能失效。',
  },
  interaction: {
    label: '交互障碍待查', action: '回看首次尝试前后的线索和输入落点，只试改一处操作提示或命中区域。',
    acceptance: '同起点、同提示下，分别记录有机会、主动尝试、自行完成的画像；完成增加且未引入误触。',
    counterexample: '若正确输入能完成，对照自发成功与错过的路径，区分没发现、没命中和没响应。',
  },
  comprehension: {
    label: '理解障碍待查', action: '先核对实际后果，只改变一处能帮助辨认规则或结果的反馈。',
    acceptance: '不告知答案，能指出发生的变化，并在另一处相似情形据此做出选择。',
    counterexample: '若能解释后果但主动选择其他路线，转查取舍或偏好。',
  },
  economy: {
    label: '数值与经济待查', action: '重放对应选择，从同一可达起点对照另一选择与等待，独立核对收支和后续机会。',
    acceptance: '复核回执、净收益和下一次可选时点；换起点再查原先占优的路线是否仍无代价。',
    counterexample: '若更换起点、目标或观察窗口后优势反转，不按单次收益调价。',
  },
  'core-gameplay': {
    label: '核心玩法待查', action: '先确认已能操作且理解规则，再从同一局面只换一个决定，追到下一次选择。',
    acceptance: '能指出两条路线不同的后果和代价；换局面后记录是否主动改手，保留不改手的理由。',
    counterexample: '若只在未理解或未进入选择时受阻，先查入口和表达，不判断玩法深度。',
  },
  preference: {
    label: '画像偏好', action: '与目标受众和相反偏好对照，不直接转成改动。',
    acceptance: '在相同机会下记录不同画像的实际选择、放弃理由与受影响的既有体验。',
    counterexample: '若偏好不同却作出同一选择，先核对是否真的有其他可行路线。',
  },
  strength: {
    label: '值得保留', action: '把这段体验列入回归对照，保留原起点、操作和收尾方式。',
    acceptance: '改动后仍能重现原先的正向表现，不需新增提示或额外步骤。',
    counterexample: '若原路径被打断或只能在引导后重现，缩小改动再测。',
  },
  gap: {
    label: '证据不足', action: '补测缺失的机会、操作或后果，未到达和主动放弃分开记。',
    acceptance: '留存可回查的对应材料；没有机会仍记未覆盖，不判成败或意愿。',
    counterexample: '未看到不代表不存在，补测成功也不回填初见。',
  },
  collection: {
    label: '采集与复核', action: '隔离有疑问的记录，核对原帧、操作坐标和采集条件，必要时重采。',
    acceptance: '能独立核对输入与观察；未澄清的记录不作为产品改动依据。',
    counterexample: '先排除代理误判、预算和工具限制，不把中断当作主动退出。',
  },
};

const text = value => typeof value === 'string' ? value.trim() : '';
const normalize = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').replace(/[。.]$/u, '').toLowerCase() || value;
// When one cause crosses domains, check failures and access before downstream choices.
const categoryOrder = Object.keys(guidance);
const unique = values => [...new Set(values.filter(Boolean))];
const actionKinds = new Set(['frame', 'step', 'blind-motion']);
const quarantine = { misread: '代理读图错误', misclick: '代理落点错误', unknown: '帧判读待核' };

// Only a cited deliberate input can supply a behavioral outcome. A metric carrying
// a step number, a changed frame or a negative recommendation is not an outcome.
function references(personaId, domain, entry, run, byStep, byFrame) {
  const evidence = [];
  const seen = new Set();
  for (const { kind, ref, sessionId, stepIndex } of entry.evidence) {
    if (sessionId && sessionId !== run.sessionId) continue;
    const decision = actionKinds.has(kind) && (stepIndex ? byStep.get(stepIndex) : kind === 'frame' && byFrame.get(ref));
    const index = stepIndex ?? decision?.stepIndex;
    const key = JSON.stringify([kind, ref, index]);
    if (seen.has(key)) continue;
    seen.add(key);
    const link = { personaId, domain, sessionId: run.sessionId, kind, ref, stepIndex: index,
      fact: text(entry.fact), summary: entry.summary, reach: entry.reach, score: entry.score, independent: run.independent };
    if (decision) {
      const { target, expectation, observation, matchedExpectation, stage } = decision;
      Object.assign(link, { target: text(target), expectation: text(expectation), observation: text(observation), stage });
      if (link.expectation && link.observation && typeof matchedExpectation === 'boolean') link.matchedExpectation = matchedExpectation;
    }
    evidence.push(link);
  }
  return evidence;
}

function classify(domain, entry, evidence, fork) {
  const { score, reach } = entry;
  const operated = ['operated', 'verified'].includes(reach) && evidence.some(e => e.target !== undefined);
  if (score === 'uncovered' || !text(entry.fact) || !evidence.length || (!operated && reach !== 'observed')) return 'gap';
  if (domain === 'balance-economy' && !(reach === 'verified' && fork?.sha256 && fork.sha256 === entry.forkDigest &&
      fork.choices.includes(entry.choice) && evidence.some(e => e.kind === 'metric' && e.ref === 'fork') &&
      evidence.some(e => e.stage === 'choice' && e.target && e.matchedExpectation === true))) return 'gap';
  if (score >= 4) return 'strength';
  if (score === 3) return 'neutral';
  const missed = operated && evidence.some(e => e.matchedExpectation === false);
  const matched = operated && evidence.some(e => e.matchedExpectation === true);
  if (domain === 'polish-value' && reach === 'verified' && missed) return 'fault';
  if (domain === 'balance-economy') return 'economy';
  if (missed) return 'interaction';
  if (text(entry.preference) && (!operated || text(entry.preference) === text(entry.summary))) return 'preference';
  if (domain === 'ux-feel') return matched ? 'comprehension' : 'interaction';
  if (domain === 'core-gameplay' || domain === 'systems-content') {
    return matched || (operated && evidence.some(e => ['choice', 'growth', 'repetition', 'return'].includes(e.stage)))
      ? 'core-gameplay' : 'gap';
  }
  if (domain === 'polish-value') return text(entry.preference) ? 'preference' : 'gap';
  return 'comprehension';
}

function item(bucket, group) {
  const { evidence, categories } = group[bucket];
  const category = categoryOrder.find(key => categories.has(key));
  const task = bucket === 'tasks';
  const blocker = task && evidence.some(e => e.score === 1 && e.reach === 'verified' && e.matchedExpectation === false);
  const priority = task ? (blocker ? 'blocker' : 'risk') : category;
  const rank = blocker ? 'P0' : evidence.some(e => ['verified', 'operated'].includes(e.reach)) ? 'P1' : 'P2';
  const counterEvidence = task ? [...(group.protect?.evidence ?? []),
    ...(group.neutral?.evidence.filter(e => e.matchedExpectation === true) ?? [])] :
    bucket === 'protect' ? group.tasks?.evidence ?? [] : [];
  const advice = guidance[category];
  const mismatch = task && evidence.find(e => e.reach !== 'observed' && e.matchedExpectation === false);
  const first = mismatch || evidence[0];
  const basis = mismatch ? '操作结果与预期不符，原因待复核' : rank === 'P2' ? '仅有观察，未核实操作后果' : '有操作记录，未据此认定故障';
  const subject = category === 'preference' ? first.preference : category === 'collection' ? group.rootCause : first.reason || first.fact;
  const checked = evidence.find(e => e.counterexample);
  const counterexample = checked?.counterexample ?? (counterEvidence.length
    ? `同一根因有不同记录，先核对机会与路径：${counterEvidence[0].fact}` : advice.counterexample);
  return { id: `${bucket}-${digest(group.key).slice(0, 16)}`, rootCause: group.rootCause, category, priority,
    ...(task && { rank, basis }), ...advice, title: `${advice.label}：${subject}`, counterexample, counterEvidence,
    personaIds: unique(evidence.map(e => e.personaId)), domains: unique(evidence.map(e => e.domain)), evidence };
}

/** Triage an audited synthetic panel. Priorities lack step references and can
 * split one cause into risks and blockers, so use the reviewed cells directly. */
export function buildFeedback(report) {
  const result = { tasks: [], protect: [], gaps: [], preferences: [], collection: [] };
  if (report.evidenceSource && !['synthetic-persona', 'none'].includes(report.evidenceSource)) return result;
  const groups = new Map();
  function add(bucket, rootCause, category, evidence) {
    const key = normalize(rootCause);
    if (!groups.has(key)) groups.set(key, { rootCause, key });
    const group = groups.get(key);
    const part = group[bucket] ??= { categories: new Set(), evidence: [] };
    part.categories.add(category);
    part.evidence.push(...evidence);
  }
  const collect = (reason, personaId, fact) => add('collection', reason, 'collection', [{ personaId, domain: null, fact }]);
  if (report.valid !== true) collect('批次未通过校验', null, '请先处理报告中的校验错误。');
  for (const personaId of report.rosterMissing ?? []) {
    add('gaps', '缺少画像评审', 'gap', [{ personaId, domain: null, fact: '缺少画像评审' }]);
  }
  for (const run of report.runs) {
    const { personaId } = run;
    if (run.captureError || run.stopReason === 'interrupted') {
      collect('采集中断', personaId, text(run.captureError) || '采集未完成');
      continue;
    }
    if (run.stopReason === 'budget') collect('输入预算耗尽', personaId, '预算用尽，不推断主动退出。');
    const review = report.reviewsByPersona[personaId];
    const byStep = new Map(run.decisions.map(d => [d.stepIndex, d]));
    const byFrame = new Map(run.decisions.filter(d => d.frame).map(d => [d.frame, d]));
    const flags = (report.adjudications ?? []).filter(a => a.personaId === personaId && a.kind !== 'correct');
    const cited = new Set();
    function isolate(flag, domain, ref) {
      cited.add(flag);
      add('collection', quarantine[flag.kind], 'collection', [{ personaId, domain, stepIndex: flag.stepIndex,
        sessionId: run.sessionId, ref: ref ?? byStep.get(flag.stepIndex)?.frame, adjudication: flag.kind, fact: flag.reason }]);
    }
    if (report.valid === true && review?.evidenceSource === 'synthetic-persona') {
      for (const [domain, entry] of Object.entries(review.domains)) {
        if (entry.score === 'not-applicable') continue;
        const evidence = references(personaId, domain, entry, run, byStep, byFrame);
        // A fact is asserted for the whole cell, not once per reference. A clean
        // extra reference cannot rehabilitate a claim based on a mistaken frame.
        let contaminated = false;
        for (const flag of flags) {
          const hit = evidence.find(e => e.stepIndex === flag.stepIndex ||
            (e.kind === 'frame' && !e.stepIndex && !byStep.get(flag.stepIndex)?.frame));
          if (hit) {
            isolate(flag, domain, hit.stepIndex ? hit.ref : undefined);
            contaminated = true;
          }
        }
        if (contaminated) continue;
        const category = classify(domain, entry, evidence, report.fork);
        const root = text(entry.rootCause) || text(entry.fact);
        if (category === 'gap') {
          const reason = entry.uncoveredReason === 'pending-playtest' ? '尚未试玩' : text(entry.uncoveredReason) || '缺少对应操作或后果';
          add('gaps', root || domain, 'gap', evidence.length ? evidence.map(e => ({ ...e, fact: e.fact || reason, reason })) :
            [{ personaId, domain, fact: text(entry.fact) || reason, reason, reach: entry.reach }]);
          continue;
        }
        if (text(entry.preference)) add('preferences', root, 'preference', evidence.map(e => ({ ...e, preference: text(entry.preference) })));
        if (category === 'preference') continue;
        const bucket = category === 'strength' ? 'protect' : category === 'neutral' ? 'neutral' : 'tasks';
        if (bucket === 'tasks') {
          for (const trigger of review.vetoTriggered ?? []) {
            const check = review.vetoChecks?.[trigger];
            if (check?.confirmed !== true || !text(check.counterexample) || !check.evidence?.stepIndex) continue;
            const link = evidence.find(e => e.stepIndex === check.evidence.stepIndex && e.sessionId === check.evidence.sessionId);
            if (link) link.counterexample = check.counterexample;
          }
        }
        add(bucket, root, category, evidence);
      }
    }
    for (const flag of flags) if (!cited.has(flag)) isolate(flag, null);
  }
  for (const group of groups.values()) {
    for (const bucket of Object.keys(result)) if (group[bucket]) result[bucket].push(item(bucket, group));
  }
  result.tasks.sort((a, b) => a.rank.localeCompare(b.rank) || b.personaIds.length - a.personaIds.length || a.id.localeCompare(b.id));
  return result;
}
