const channels = {
  confirmed: ['user'],
  rejected: ['user'],
  locked_invariant: ['user'],
  hard_ban: ['user'],
  ux_contract: ['user'],
  observation: ['playtest', 'simulation', 'user', 'inspection'],
  verified: ['playtest', 'simulation', 'inspection'],
  question: ['user', 'designer', 'playtest', 'inspection', 'simulation'],
  proposal: ['designer'],
};
const fields = ['id', 'topic', 'kind', 'text', 'reason', 'source', 'origin', 'version'];
const optionalFields = ['project', 'supersedes', 'requires', 'guard', 'issueId', 'scope', 'example', 'review', 'method'];
const scopes = ['concept-single', 'concept-screen', 'runtime-single', 'runtime-screen', 'gameplay'];
const decisions = new Set(['confirmed', 'rejected']);
const contracts = new Set(['locked_invariant', 'hard_ban', 'ux_contract']);
const userOwned = new Set([...decisions, ...contracts]);
const unresolved = new Set(['question', 'proposal']);
const METRIC_OPS = new Set(['>=', '<=', '>', '<', '==', '!=']);

export function checkId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id)) {
    throw new Error(`Invalid project or record ID: ${id}`);
  }
  return id;
}

function validateGuard(guard, fail) {
  if (!guard || typeof guard !== 'object' || Array.isArray(guard)) fail('invalid guard');
  if (guard.type === 'metric') {
    if (typeof guard.path !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(guard.path)) fail('invalid metric guard path');
    if (!METRIC_OPS.has(guard.op)) fail('invalid metric guard op');
    if (!['number', 'boolean', 'string'].includes(typeof guard.value)) fail('invalid metric guard value');
    if (typeof guard.value === 'number' && !Number.isFinite(guard.value)) fail('invalid metric guard number');
    return;
  }
  if (guard.type === 'forbid_defect') {
    if (!Array.isArray(guard.codes) || !guard.codes.length || guard.codes.some(c => typeof c !== 'string' || !c.trim())) {
      fail('invalid forbid_defect guard codes');
    }
    return;
  }
  if (guard.type === 'forbid_tag') {
    if (!Array.isArray(guard.tags) || !guard.tags.length || guard.tags.some(t => typeof t !== 'string' || !t.trim())) {
      fail('invalid forbid_tag guard tags');
    }
    return;
  }
  fail('unknown guard type');
}

export function checkIssue(issueId, scope) {
  checkId(issueId);
  if (!scopes.includes(scope)) throw new Error(`scope 需选用 ${scopes.join(' / ')}`);
}

function requireTextFields(value, name, keys, fail) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !keys.includes(k))) {
    fail(`${name} 仅支持 ${keys.join(' / ')}`);
  }
  for (const key of keys) {
    if (typeof value[key] !== 'string' || !value[key].trim()) fail(`缺少 ${name}.${key}`);
  }
}

function validateIssue(row, records, fail) {
  const { issueId, scope, example, review, method } = row;
  if (issueId === undefined && scope === undefined && example === undefined && review === undefined && method === undefined) return;
  checkIssue(issueId, scope);
  if (example !== undefined) {
    if (!decisions.has(row.kind)) fail('example 只能随用户明确确认或否决的对象记录');
    requireTextFields(example, 'example', ['file', 'goal', 'subject', 'camera', 'size', 'limits'], fail);
    if (/^[\\/]|:|(?:^|[\\/])\.\.(?:[\\/]|$)|\0/.test(example.file)) fail('example.file 需为项目内相对路径');
  }
  if (method !== undefined) {
    if (row.kind !== 'verified') fail('method 只记录已验证的判断方法');
    requireTextFields(method, 'method', ['procedure', 'limits'], fail);
  }
  if (review !== undefined) {
    if (row.kind !== 'proposal') fail('review 是设计者的复盘判断，请单独记录为 proposal');
    requireTextFields(review, 'review', ['recommendation', 'choice', 'result', 'feedback'], fail);
    // 复盘按当时的 ID 核对。即使选择已被后来的反馈取代，也不能改指新记录。
    const lookup = (key, kinds) => {
      const prior = records.get(checkId(review[key]));
      if (!prior || prior.issueId !== issueId || prior.scope !== scope || !kinds.includes(prior.kind) || prior.review) {
        fail(`review.${key} 必须引用同一问题和范围内先前的 ${kinds.join(' / ')} 记录`);
      }
      return prior;
    };
    lookup('recommendation', ['proposal']);
    lookup('choice', ['confirmed']);
    const result = lookup('result', ['verified']);
    const feedback = lookup('feedback', ['confirmed', 'rejected']);
    if (review.choice === review.feedback) fail('review.feedback 需独立记录改后反馈');
    if (result.version !== feedback.version) fail('review.result 与 review.feedback 版本不符');
  }
}

// Input is an ordered log for one project. Only explicit links retire a record.
export function summarizeMemory(project, entries) {
  checkId(project);
  const records = new Map();
  const retired = new Map();
  for (const row of entries) {
    checkId(row?.id);
    const fail = message => { throw new Error(`${project}/${row.id}: ${message}`); };
    if (row.project !== project) fail('project mismatch');
    for (const field of fields) {
      if (typeof row[field] !== 'string' || !row[field].trim()) fail(`missing ${field}`);
    }
    if (Object.keys(row).some(k => !fields.includes(k) && !optionalFields.includes(k))) {
      fail('unknown field');
    }
    if (row.requires !== undefined && (row.kind !== 'question' || !channels.verified.includes(row.requires))) {
      fail('invalid required evidence');
    }
    if (!Object.hasOwn(channels, row.kind) || !channels[row.kind].includes(row.origin)) fail('invalid evidence origin');
    if (row.guard !== undefined) {
      if (!contracts.has(row.kind)) fail('guard is only allowed on contract records');
      validateGuard(row.guard, fail);
    }
    if (records.has(row.id)) fail('duplicate ID');
    validateIssue(row, records, fail);
    if (row.supersedes !== undefined) {
      const old = records.get(checkId(row.supersedes));
      if (!old || retired.has(old.id) || old.topic !== row.topic) fail('expected active predecessor on same topic');
      if (old.issueId !== undefined && (old.issueId !== row.issueId || old.scope !== row.scope)) {
        fail('supersedes 需保留原记录的 issueId 和 scope');
      }
      if (userOwned.has(old.kind) && !userOwned.has(row.kind)) fail('only a user decision can replace a decision');
      if (!userOwned.has(old.kind) && !unresolved.has(old.kind)) fail('preserve measured evidence separately');
      if (unresolved.has(old.kind) && row.kind === 'observation') fail('an observation cannot close a question');
      if (old.requires && (row.kind !== 'verified' || row.origin !== old.requires)) {
        fail(`requires verification by ${old.requires}`);
      }
      retired.set(old.id, row.id);
    }
    records.set(row.id, row);
  }
  const result = {
    project,
    decisions: [],
    contracts: { lockedInvariants: [], hardBans: [], uxContracts: [] },
    open: [],
    evidence: [],
    history: [],
  };
  for (const entry of entries) {
    if (retired.has(entry.id)) result.history.push({ ...entry, replacedBy: retired.get(entry.id) });
    else if (decisions.has(entry.kind)) result.decisions.push(entry);
    else if (entry.kind === 'locked_invariant') result.contracts.lockedInvariants.push(entry);
    else if (entry.kind === 'hard_ban') result.contracts.hardBans.push(entry);
    else if (entry.kind === 'ux_contract') result.contracts.uxContracts.push(entry);
    else if (unresolved.has(entry.kind)) result.open.push(entry);
    else result.evidence.push(entry);
  }
  return result;
}

// 只从仍有效的明确选择中找素材。缺图不改变用户决定，也不能从复盘推测用户偏好。
export function recallIssue(memory, issueId, scope, { available, camera, size }) {
  checkIssue(issueId, scope);
  const matches = row => row.issueId === issueId && row.scope === scope;
  const decisions = memory.decisions.filter(matches);
  const open = memory.open.filter(matches);
  const unavailable = [];
  const latest = kind => decisions.findLast(row => {
    const example = row.example;
    if (row.kind !== kind || !example) return false;
    if (camera !== undefined && example.camera !== camera) return false;
    if (size !== undefined && example.size !== size) return false;
    if (available(example.file)) return true;
    unavailable.push(row.id);
    return false;
  }) ?? null;
  return {
    project: memory.project, issueId, scope,
    reviews: open.filter(row => row.review),
    positive: latest('confirmed'), negative: latest('rejected'), unavailable,
    decisions, open: open.filter(row => !row.review), evidence: memory.evidence.filter(matches),
    contracts: Object.values(memory.contracts).flat().filter(matches), history: memory.history.filter(matches),
  };
}

export function recurringMethods(memories) {
  const groups = new Map();
  const seen = new Set();
  for (const { project, evidence } of memories) {
    if (seen.has(project)) continue;
    seen.add(project);
    for (const { id, kind, scope, method } of evidence) {
      if (kind !== 'verified' || !method) continue;
      const { procedure, limits } = method;
      const key = JSON.stringify([scope, procedure, limits]);
      if (!groups.has(key)) groups.set(key, { scope, procedure, limits, references: [] });
      groups.get(key).references.push({ project, id });
    }
  }
  return [...groups.values()].filter(g => g.references.some(r => r.project !== g.references[0].project));
}

export function recurringDecisions(memories) {
  const groups = new Map();
  for (const { decisions } of memories) {
    for (const { project, id, kind, topic, text } of decisions) {
      const key = JSON.stringify([kind, topic, text]);
      if (!groups.has(key)) groups.set(key, { kind, topic, text, references: [] });
      groups.get(key).references.push({ project, id });
    }
  }
  return [...groups.values()].filter(g => new Set(g.references.map(r => r.project)).size > 1);
}

function readPath(obj, path) {
  let current = obj;
  for (const segment of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = current[segment];
  }
  return current;
}

function evalMetricOp(actual, op, expected) {
  if (op === '==') return actual === expected;
  if (op === '!=') return actual !== expected;
  if (typeof actual !== 'number' || typeof expected !== 'number') return false;
  if (op === '>=') return actual >= expected;
  if (op === '<=') return actual <= expected;
  if (op === '>') return actual > expected;
  if (op === '<') return actual < expected;
  return false;
}

// Only a measured check can rule out its own defects. Legacy reports omit coverage.
const defectChecks = {
  mechanicBypass: ['DECORATIVE_RULE', 'INVERSE_INCENTIVE', 'LOW_MECHANIC_CONTRIBUTION', 'UNPRESSURED_CAP_HOARDING', 'BYPASSABLE_CORE'],
  signatureMoments: ['SIGNATURE_NEVER_REALIZED', 'SIGNATURE_NO_IMPACT', 'SIGNATURE_TOO_LATE'],
  feedbackPacing: ['EMPTY_ACTION_LOOP', 'FEEDBACK_DROUGHT', 'DOOMED_TAIL', 'INSUFFICIENT_REACTION_WINDOW'],
  progressionCurve: ['TRIVIAL_RUN1_CLEAR', 'SHOP_BUYOUT_COLLAPSE', 'DEAD_RUN_STALL', 'FLAT_PROGRESSION'],
  climaxBurst: ['TIMID_CLIMAX_PAYOFF', 'NO_SETUP_PAYOFF_CASCADE'],
  buildDivergence: ['LAYOUT_INDIFFERENCE', 'SINGLE_DOMINANT_BUILD'],
  economyTension: ['OVERFUNDED_ECONOMY', 'UNDERBUILT_STOMP', 'ZERO_PRESSURE_CRUISE'],
  lazyWinProbe: ['LAZY_WIN_EXPLOIT'],
};

function collectDefectCodes(subject) {
  const codes = new Set();
  const ingest = list => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (typeof item === 'string' && item.trim()) codes.add(item.trim());
      else if (item && typeof item === 'object' && typeof item.code === 'string') codes.add(item.code.trim());
    }
  };
  ingest(subject?.defects);
  ingest(subject?.blockers);
  const exp = subject?.experienceDiagnostics ?? subject?.data?.experienceDiagnostics;
  ingest(exp?.defects);
  const measured = new Set();
  for (const [name, check] of Object.entries(exp ?? {})) {
    const reports = Array.isArray(check) ? check : [check];
    for (const report of reports) {
      ingest(report?.findings);
      ingest(report?.defects);
    }
    if (!Object.hasOwn(defectChecks, name) || !reports.length) continue;
    if (exp.coverage && (!exp.coverage.executed.includes(name) || exp.coverage.uncovered.includes(name))) continue;
    if (reports.some(r => !r || r.status === 'uncovered' || !Array.isArray(r.findings ?? r.defects))) continue;
    for (const code of defectChecks[name]) {
      if (code === 'INSUFFICIENT_REACTION_WINDOW' && !check.worstReactionWindow && !Number.isFinite(check.minReactionWindowMs)) continue;
      measured.add(code);
    }
  }
  return { codes, measured };
}

function collectSubjectTokens(subject) {
  const tokens = [];
  const pushStrings = value => {
    if (typeof value === 'string' && value.trim()) tokens.push(value.toLowerCase());
    else if (Array.isArray(value)) value.forEach(pushStrings);
  };
  pushStrings(subject?.tags);
  pushStrings(subject?.mechanics);
  pushStrings(subject?.features);
  pushStrings(subject?.summary);
  pushStrings(subject?.text);
  pushStrings(subject?.notes);
  return tokens;
}

/**
 * Evaluate active project contracts (locked_invariant, hard_ban, ux_contract)
 * with declarative guards against an audit/experience report or candidate design.
 */
export function checkContractViolations(memory, subject) {
  const allContracts = [
    ...(memory?.contracts?.lockedInvariants ?? []),
    ...(memory?.contracts?.hardBans ?? []),
    ...(memory?.contracts?.uxContracts ?? []),
  ];
  const { codes: defects, measured } = collectDefectCodes(subject);
  const tokens = collectSubjectTokens(subject);
  const violations = [];
  const uncovered = [];
  let checked = 0;

  for (const contract of allContracts) {
    if (!contract.guard) continue;
    checked += 1;
    const { guard } = contract;
    if (guard.type === 'metric') {
      const actual = readPath(subject, guard.path);
      if (actual === undefined) {
        uncovered.push({
          contractId: contract.id,
          kind: contract.kind,
          topic: contract.topic,
          text: contract.text,
          reason: 'METRIC_MISSING',
          path: guard.path,
        });
      } else if (!evalMetricOp(actual, guard.op, guard.value)) {
        violations.push({
          contractId: contract.id,
          kind: contract.kind,
          topic: contract.topic,
          text: contract.text,
          reason: 'METRIC_REGRESSION',
          path: guard.path,
          expected: `${guard.op} ${guard.value}`,
          actual,
        });
      }
    } else if (guard.type === 'forbid_defect') {
      const hit = guard.codes.filter(code => defects.has(code));
      const missing = guard.codes.filter(code => !defects.has(code) && !measured.has(code));
      if (missing.length) uncovered.push({
        contractId: contract.id, kind: contract.kind, topic: contract.topic, text: contract.text,
        reason: 'DEFECT_CHECK_MISSING', codes: missing,
      });
      if (hit.length > 0) {
        violations.push({
          contractId: contract.id,
          kind: contract.kind,
          topic: contract.topic,
          text: contract.text,
          reason: 'FORBIDDEN_DEFECT_PRESENT',
          codes: hit,
        });
      }
    } else if (guard.type === 'forbid_tag') {
      const hit = guard.tags.filter(tag => {
        const needle = tag.toLowerCase();
        return tokens.some(token => token.includes(needle));
      });
      if (hit.length > 0) {
        violations.push({
          contractId: contract.id,
          kind: contract.kind,
          topic: contract.topic,
          text: contract.text,
          reason: 'HARD_BAN_TRIGGERED',
          tags: hit,
        });
      }
    }
  }

  return {
    project: memory?.project ?? null,
    ok: violations.length === 0,
    complete: uncovered.length === 0,
    checked,
    violations,
    uncovered,
  };
}
