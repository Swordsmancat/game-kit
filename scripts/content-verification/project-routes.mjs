import { netChanges } from './plan.mjs';

// Imported by both the CLI preview and the isolated runner. Only the adapter supplies registrations.
export function projectRoutes(spec) {
  if (!spec.verification) return;
  const keys = Object.fromEntries(Object.entries(spec.tables).map(([table, value]) => [table, value.schema.key]));
  return { ...spec.verification, keys };
}

const own = (object, key) => object && Object.hasOwn(object, key) ? object[key] : undefined;

export function planProjectRoutes(routes, changes, direct) {
  const selected = new Set(['source.revision']);
  const reasons = [];
  const visiting = new Set();
  function include(id) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9.-]{0,79}$/u.test(id) || id.endsWith('.') ||
        ['coverage', 'source.revision'].includes(id)) throw new Error(`Invalid project check id: ${id}`);
    if (selected.has(id)) return;
    if (visiting.has(id)) throw new Error(`Cyclic project check dependency: ${id}`);
    visiting.add(id);
    for (const prerequisite of own(routes.requires, id) ?? []) include(prerequisite);
    visiting.delete(id);
    selected.add(id);
  }
  function select(reason, ids) {
    if (!Array.isArray(ids) || !ids.length) {
      selected.add('coverage');
      reasons.push({ ...reason, checks: ['coverage'] });
      return;
    }
    for (const id of ids) include(id);
    reasons.push({ ...reason, checks: ids });
  }
  for (const file of direct?.files ?? []) select({ file }, own(routes.files, file));
  for (const table of direct?.reordered ?? []) select({ table, operation: 'reorder' });
  for (const { table, id, before, after } of netChanges(changes)) {
    if (!before && !after) continue;
    if (!before || !after) {
      const operation = after ? 'create' : 'remove';
      select({ table, id, operation }, own(routes[operation], table));
      continue;
    }
    for (const field of Object.keys(after)) {
      if (field !== routes.keys[table] && before[field] !== after[field]) {
        select({ table, id, field }, own(own(routes.fields, table), field));
      }
    }
  }
  return { plan: reasons.length ? [...selected] : [], reasons };
}
