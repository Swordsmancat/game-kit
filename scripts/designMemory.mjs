const channels = {
  confirmed: ['user'], rejected: ['user'],
  observation: ['playtest', 'simulation', 'user', 'inspection'],
  verified: ['playtest', 'simulation', 'inspection'],
  question: ['user', 'designer', 'playtest', 'inspection', 'simulation'],
  proposal: ['designer'],
};
const fields = ['id', 'topic', 'kind', 'text', 'reason', 'source', 'origin', 'version'];
const decisions = new Set(['confirmed', 'rejected']);
const unresolved = new Set(['question', 'proposal']);

export function checkId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id)) {
    throw new Error(`Invalid project or record ID: ${id}`);
  }
  return id;
}

// Input is an ordered log for one project. Only explicit links retire a record.
export function summarizeMemory(project, entries) {
  checkId(project);
  const active = new Map();
  const retired = new Map();
  for (const row of entries) {
    checkId(row?.id);
    const fail = message => { throw new Error(`${project}/${row.id}: ${message}`); };
    if (row.project !== project) fail('project mismatch');
    for (const field of fields) {
      if (typeof row[field] !== 'string' || !row[field].trim()) fail(`missing ${field}`);
    }
    if (Object.keys(row).some(k => !fields.includes(k) && !['project', 'supersedes', 'requires'].includes(k))) fail('unknown field');
    if (row.requires !== undefined && (row.kind !== 'question' || !channels.verified.includes(row.requires))) {
      fail('invalid required evidence');
    }
    if (!Object.hasOwn(channels, row.kind) || !channels[row.kind].includes(row.origin)) fail('invalid evidence origin');
    if (active.has(row.id) || retired.has(row.id)) fail('duplicate ID');
    if (row.supersedes !== undefined) {
      const old = active.get(checkId(row.supersedes));
      if (!old || old.topic !== row.topic) fail('expected active predecessor on same topic');
      if (decisions.has(old.kind) && !decisions.has(row.kind)) fail('only a user decision can replace a decision');
      if (!decisions.has(old.kind) && !unresolved.has(old.kind)) fail('preserve measured evidence separately');
      if (unresolved.has(old.kind) && row.kind === 'observation') fail('an observation cannot close a question');
      if (old.requires && (row.kind !== 'verified' || row.origin !== old.requires)) {
        fail(`requires verification by ${old.requires}`);
      }
      active.delete(old.id);
      retired.set(old.id, row.id);
    }
    active.set(row.id, row);
  }
  const result = { project, decisions: [], open: [], evidence: [], history: [] };
  for (const entry of active.values()) {
    if (decisions.has(entry.kind)) result.decisions.push(entry);
    else if (unresolved.has(entry.kind)) result.open.push(entry);
    else result.evidence.push(entry);
  }
  for (const row of entries) {
    if (retired.has(row.id)) result.history.push({ ...row, replacedBy: retired.get(row.id) });
  }
  return result;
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
