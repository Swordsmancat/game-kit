// Keep this entry dependency-free. Preview and post-commit use the same selection.
const outpost = {
  items: {
    cost: ['shop.purchase', 'shop.old-save', 'ui.viewports', 'economy.balance', 'save.migration'],
    scoreBonus: ['shop.purchase', 'shop.old-save', 'economy.balance', 'economy.settlement', 'save.migration'],
    requires: ['shop.unlock', 'shop.purchase', 'shop.old-save', 'economy.balance'],
    unlockMetaRuns: ['shop.unlock', 'shop.purchase', 'shop.old-save', 'economy.balance'],
    nameZh: ['ui.viewports'], nameEn: ['ui.viewports'],
    icon: ['shop.icon', 'ui.viewports'], sfx: ['shop.audio'],
  },
};
const combat = ['combat.damage', 'level.win', 'ui.viewports'];
const level = ['level.win', 'level.comparison', 'ui.viewports', 'level.defeat', 'combat.combo'];
const split = ['combat.damage', 'combat.split', 'level.win', 'ui.viewports'];
const beacon = {
  weapons: { attack: [...combat, 'combat.combo'], unlockKills: ['combat.unlock', ...combat, 'combat.combo'], name: ['ui.viewports'], rarity: ['ui.viewports'] },
  enemies: { hp: combat, behavior: split, child: split, name: ['ui.viewports'] },
  spawns: { turn: level, lane: level, distance: level, enemy: level },
  feedback: { label: ['ui.viewports'], color: ['ui.viewports'] },
};

const roll = ['starter.rules', 'starter.turn'];
const action = ['starter.rules', 'starter.action'];
const profiles = new Map([
  ['starter-roll/v1', { rewards: { scorePerPoint: roll, goldPerPoint: roll } }],
  ['starter-action/v1', { rewards: { minScore: action, maxScore: action } }],
]);

// File-level changes select representative routes, never invented row edits.
const purchase = ['shop.purchase', 'shop.old-save', 'ui.viewports'];
const economy = ['economy.balance', 'economy.settlement', 'save.migration'];
const battle = ['level.win', 'ui.viewports', 'combat.combo', 'level.defeat'];
const shopMedia = ['shop.icon', 'ui.viewports', 'shop.audio'];
const sourceRoutes = {
  'p1-2d-outpost': {
    'src/core/contentCatalog.ts': [...purchase, ...economy], 'src/core/outpostState.ts': [...purchase, 'shop.unlock', ...economy],
    'src/core/saveMigration.ts': ['shop.old-save', 'shop.purchase', 'save.migration'], 'src/dev/adapter.ts': purchase,
    'src/ui/outpostView.ts': ['ui.viewports', 'shop.icon', 'shop.purchase', 'economy.settlement'], 'src/ui/shopMedia.ts': shopMedia,
    'src/main.ts': [...purchase, ...shopMedia, ...economy], 'index.html': ['ui.viewports', 'shop.purchase', 'economy.settlement'],
  },
  'beacon-run': {
    'src/core/game.ts': ['combat.unlock', ...battle], 'src/main.ts': battle,
    'src/style.css': ['ui.viewports', 'level.defeat'], 'index.html': battle,
  },
  'starter-roll/v1': {
    'src/core/actions.ts': roll, 'src/core/state.ts': roll, 'src/main.ts': roll, 'src/gameConfig.ts': roll,
    'src/dev/adapter.ts': roll, 'index.html': roll,
  },
  'starter-action/v1': {
    'src/core/state.ts': action, 'src/main.ts': action, 'src/style.css': action, 'src/gameConfig.ts': action,
    'src/dev/adapter.ts': action, 'index.html': action,
  },
};

// A transaction can touch one key repeatedly. Compare the first state with the last,
// keeping first-touch order and distinguishing numeric keys from text keys.
export function netChanges(changes) {
  if (changes.length < 2) return changes;
  const rows = new Map();
  for (const { table, id, before, after } of changes) {
    const key = JSON.stringify([table, id]);
    const row = rows.get(key);
    if (row) row.after = after;
    else rows.set(key, { table, id, before, after });
  }
  return rows.values();
}

export function verificationPlan(game, changes, affected = [], direct, domain) {
  const starter = profiles.get(domain);
  const mapping = starter ?? (game === 'p1-2d-outpost' ? outpost : game === 'beacon-run' ? beacon : undefined);
  if (!mapping) return [];
  const checks = new Set(['source.revision']);
  if (direct) {
    const routes = sourceRoutes[starter ? domain : game];
    for (const file of direct.files) {
      if (!Object.hasOwn(routes, file)) checks.add('coverage');
      else for (const check of routes[file]) checks.add(check);
    }
    if (direct.reordered.length) checks.add('coverage');
  }
  for (const { table, id, before, after } of netChanges(changes)) {
    if (!before && !after) continue;
    if (!Object.hasOwn(mapping, table)) {
      checks.add('coverage');
      continue;
    }
    if (!after) {
      if (table === 'items') {
        checks.add('shop.unlock');
        checks.add('shop.old-save');
        checks.add('ui.viewports');
      } else if (table === 'enemies' || table === 'weapons') {
        checks.add('level.win');
        if (table === 'weapons') {
          checks.add('ui.viewports');
          if (id === 'flare' || id === 'bell') checks.add('combat.combo');
        }
      }
    }
    for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
      if (key === 'id' || before?.[key] === after?.[key]) continue;
      if (!Object.hasOwn(mapping[table], key)) {
        checks.add('coverage');
        continue;
      }
      if (!after && table !== 'spawns') continue;
      if (!before && table === 'enemies' && after.behavior !== 'split' && ['behavior', 'child'].includes(key)) continue;
      for (const check of mapping[table][key]) checks.add(check);
      if (table === 'items' && key === 'cost' && affected.some(row => row.table === table && row.id !== id)) {
        checks.add('shop.unlock');
      }
      if (table === 'enemies' && key !== 'name' && affected.some(row => row.table === 'spawns')) checks.add('level.comparison');
    }
  }
  return checks.size > 1 ? [...checks] : [];
}
