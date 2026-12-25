// A shared review can identify a presentation risk. Only an observed action can
// support a blocker. The same root cause may affect more than one domain.
export function describePanel(panel, report, runs, reviewsByPersona) {
  const byRoot = new Map();
  const tiers = new Map(panel.roster.map(s => [s.personaId, s.tier]));
  const add = (kind, domain, personaId, summary, root = domain) => {
    const key = JSON.stringify([kind, root]);
    const item = byRoot.get(key) ?? { kind, domain, domains: [], personaIds: [], core: 0, summary };
    if (!item.domains.includes(domain)) item.domains.push(domain);
    if (!item.personaIds.includes(personaId)) {
      item.personaIds.push(personaId);
      if (tiers.get(personaId) === 'core') item.core++;
    }
    byRoot.set(key, item);
  };
  const domainCounts = {};
  for (const d of report.domains) {
    let operated = 0;
    for (const id of report.rosterReviewed) {
      const entry = reviewsByPersona[id].domains[d.domain];
      if (entry.score !== 'not-applicable' && ['operated', 'verified'].includes(entry.reach)) operated++;
      if (typeof entry.score !== 'number') {
        if (entry.score === 'uncovered') add('gap', d.domain, id, entry.uncoveredReason || '尚未体验');
        continue;
      }
      const root = entry.rootCause || entry.fact;
      if (entry.score <= 2) {
        const kind = entry.score === 1 && entry.reach !== 'observed' ? 'blocker' : 'risk';
        add(kind, d.domain, id, entry.summary, root);
      } else if (entry.score >= 4) add('strength', d.domain, id, entry.summary, root);
      if (entry.preference) add('preference', d.domain, id, entry.preference, entry.preference);
    }
    domainCounts[d.domain] = { histogram: Object.values(d.barsDistribution), reached: d.reachedPersonas, operated, verified: d.verifiedPersonas };
  }
  const order = ['blocker', 'risk', 'preference', 'strength', 'gap'];
  const priorities = [...byRoot.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) ||
    b.core - a.core || b.personaIds.length - a.personaIds.length);
  const unique = new Set(runs.map(r => r.trajectoryId));
  const independent = runs.filter(r => r.independent);
  const routes = new Map();
  for (const run of independent) {
    // Ignore timing and ambient pixels. Identical inputs can still come from separate sessions.
    const key = JSON.stringify(run.decisions.map(d => Object.entries(d.action).sort(([a], [b]) => a.localeCompare(b))));
    if (!routes.has(key)) routes.set(key, []);
    routes.get(key).push(run.personaId);
  }
  return { priorities, domainCounts, repeatedInputs: [...routes.values()].filter(ids => ids.length > 1),
    counts: { reviews: report.rosterReviewed.length, captures: unique.size, independent: independent.length, humans: 0 } };
}
