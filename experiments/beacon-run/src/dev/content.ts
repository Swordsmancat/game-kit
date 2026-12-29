import type { ContentDocument, ContentIssue, ProjectContent } from '@game-kit/plugin-dev-console/pure';
import { initialState, step, type State, type Tables } from '../core/game';

const domain = 'beacon-run/v1';
const writable = { writable: true } as const;
const integer = (min: number, max: number) => ({ writable: true, integer: true, min, max });

export const content: ProjectContent = {
  source: 'content.json', domain, maxChanges: 16,
  tables: {
    weapons: {
      schema: { key: 'id', facts: { id: 'string', name: 'string', rarity: 'string', attack: 'number', unlockKills: 'number' },
        terms: { names: ['武器'], facts: {
          rarity: { values: { rare: ['稀有'], common: ['普通'] } },
          attack: { names: ['攻击力'], desc: ['攻击力最高'] }, unlockKills: { names: ['解锁击杀数'] },
        } } },
      fields: { id: {}, name: writable, rarity: writable, attack: integer(1, 300), unlockKills: integer(0, 30) },
      create: true, delete: true, requiredIds: ['tide'],
      consumers: ['灯塔武器架', '命中伤害'], checks: ['最多六件，潮矛开场可用', '获胜前能解锁全部武器'],
    },
    enemies: {
      schema: { key: 'id', facts: { id: 'string', name: 'string', hp: 'number', behavior: 'string', child: 'string' },
        terms: { names: ['敌人'], facts: { behavior: { values: { split: ['分裂'], rush: ['直冲'] } } } } },
      fields: { id: {}, name: writable, hp: integer(1, 900), behavior: writable,
        child: { ...writable, references: 'enemies', optional: true, description: '分裂时向另两条航道各放出一只直冲敌人' } },
      create: true, delete: true, consumers: ['入场', '受击与分裂'], checks: ['最多八种', '仅分裂者指定直冲子体'],
    },
    spawns: {
      schema: { key: 'id', facts: { id: 'string', turn: 'number', lane: 'number', distance: 'number', enemy: 'string' },
        terms: { names: ['出场'], facts: { turn: { names: ['回合'] }, lane: { names: ['航道'] } } } },
      fields: { id: {}, turn: integer(0, 20), lane: integer(0, 2), distance: integer(1, 5), enemy: { ...writable, references: 'enemies' } },
      create: true, delete: true, consumers: ['潮汐预告', '航道编队'], checks: ['最多十六次，首回合有敌人', '可用合法操作守住灯塔'],
    },
    feedback: {
      schema: { key: 'id', facts: { id: 'string', label: 'string', color: 'string' }, terms: { names: ['反馈'] } },
      fields: { id: {}, label: writable, color: { ...writable, description: '浅色 #RRGGBB' } },
      requiredIds: ['hit'], consumers: ['炮击战报', '光束'], checks: ['短标签', '深海背景上清晰可读'],
    },
  },
  actions: [{ kind: 'attack', semantic: {
    aliases: ['调整攻击力'], patterns: ['把{target}的攻击力{value}', '将{target}的攻击力{value}'],
    target: { domain, kind: 'weapons', parameter: 'id', maxTargets: 6 },
    parameters: { value: { type: 'number', relativeTo: 'attack', integer: true, min: 1, max: 300 } },
  } }],
  validate,
};

// Called after structural and reference checks. Reject an uncertified level separately from a proven loss.
function validate(candidate: ContentDocument): ContentIssue[] {
  const data = candidate.tables as unknown as Tables;
  const issues: ContentIssue[] = [];
  for (const [table, limit] of [['weapons', 6], ['enemies', 8], ['spawns', 16], ['feedback', 1]] as const) {
    if (data[table].length > limit) issues.push({ code: 'LIMIT', table, expected: `最多 ${limit} 行` });
    for (const row of data[table]) {
      if (row.id.includes('/')) issues.push({ code: 'ID', table, id: row.id, expected: '不含分裂标记 /' });
      if ('name' in row && !/^\S{1,5}$/u.test(row.name)) issues.push({ code: 'NAME', table, id: row.id, expected: '名称 1–5 字' });
    }
  }
  if (data.weapons.find(w => w.id === 'tide')?.unlockKills !== 0) {
    issues.push({ code: 'STARTER', table: 'weapons', id: 'tide', field: 'unlockKills', expected: '初始武器需要 0 击杀' });
  }
  for (const enemy of data.enemies) {
    if (enemy.behavior === 'split' ? !data.enemies.some(e => e.id === enemy.child && e.behavior === 'rush') : enemy.child !== '') {
      issues.push({ code: 'SPLIT', table: 'enemies', id: enemy.id, field: 'child', expected: '分裂须指定直冲子体，直冲须留空' });
    }
  }
  const hit = data.feedback.find(f => f.id === 'hit');
  if (!hit || !/^\S{1,6}$/u.test(hit.label) || !readable(hit.color)) {
    issues.push({ code: 'FEEDBACK', table: 'feedback', id: 'hit', expected: '1–6 字标签和浅色 #RRGGBB' });
  }
  if (!data.spawns.some(s => s.turn === 0)) issues.push({ code: 'START', table: 'spawns', expected: '第 0 回合有敌人' });
  if (issues.length) return issues;
  return certify(data);
}

function readable(color: string): boolean {
  if (!/^#[a-f\d]{6}$/i.test(color)) return false;
  const channel = (i: number) => {
    const n = parseInt(color.slice(i, i + 2), 16) / 255;
    return n < 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722 >= 0.32;
}

function certify(data: Tables): ContentIssue[] {
  const seen = new Set<string>();
  const unlock = Math.max(...data.weapons.map(w => w.unlockKills));
  const limit = 4000;
  let won = false;
  function visit(s: State): boolean {
    if (s.phase !== 'playing' || seen.size >= limit) return false;
    // Free weapon changes make the equipped id irrelevant to reachable states.
    const key = JSON.stringify([s.turn, s.kills, s.hull, s.enemies]);
    if (seen.has(key)) return false;
    seen.add(key);
    const lanes = new Set(s.enemies.map(e => e.lane));
    if (lanes.size < 3) lanes.add([0, 1, 2].find(lane => !lanes.has(lane))!);
    for (const w of data.weapons) {
      if (w.unlockKills > s.kills) continue;
      const armed = s.weapon === w.id ? s : step(s, { kind: 'equip', id: w.id }, data);
      for (const lane of lanes) {
        const next = step(armed, { kind: 'fire', lane }, data);
        if (next.phase === 'won') {
          won = true;
          if (s.kills >= unlock) return true;
        } else if (visit(next)) return true;
        if (seen.size >= limit) return false;
      }
    }
    return false;
  }
  if (visit(initialState(data))) return [];
  if (seen.size >= limit) return [{ code: 'SEARCH_LIMIT', table: 'spawns', expected: `${limit} 个局面内找到可解锁全部武器的通关路线` }];
  return won ? [{ code: 'UNREACHABLE_UNLOCK', table: 'weapons', field: 'unlockKills', expected: '获胜前能换上每件武器' }]
    : [{ code: 'UNWINNABLE', table: 'spawns', expected: '减少敌人或提高火力，至少保留一盏灯' }];
}
