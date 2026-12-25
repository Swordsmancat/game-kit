// 雪线末班 · 北坡巡线。两只野兽各守一路；领走补给后选一路突围，体力耗尽则失败。
// 这是练习的全部规则。打开旧档只读已揭示的事实，不能再走一次侦察或战斗。
export type Rules = 4 | 5;
export type Move = 'scout' | 'take' | 'left' | 'right';
export interface Patrol {
  readonly rules: Rules;
  readonly seed: number;
  readonly formation: 'fox/hawk' | 'hawk/fox' | null;
  readonly drop: 'A-17' | 'B-04' | null;
  readonly carried: boolean;
  readonly stamina: number;
}

export function start(seed: number, rules: Rules = 5): Patrol {
  return { rules, seed, formation: null, drop: null, carried: false, stamina: 3 };
}

export function move(state: Patrol, action: Move): Patrol {
  const { seed, rules, formation, carried, stamina } = state;
  if (action === 'scout' && !formation) {
    return {
      ...state,
      formation: (seed + rules) % 2 ? 'fox/hawk' : 'hawk/fox',
      drop: (seed + rules) % 3 ? 'A-17' : 'B-04',
    };
  }
  if (action === 'take' && formation && !carried) return { ...state, carried: true };
  if (carried && stamina === 3 && (action === 'left' || action === 'right')) {
    const fox = (action === 'left') === (formation === 'fox/hawk');
    const damage = fox ? (rules === 4 ? 1 : 2) : 3;
    return { ...state, stamina: stamina - damage };
  }
  return state;
}

// Format 1 stored the item at one of two locations. Never infer the expedition rules
// from today's app version, and do not collapse an ambiguous double claim.
export function migrateTicket(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !('cache' in raw) || !('bag' in raw)) return null;
  const { cache, bag, ...rest } = raw;
  if (bag !== null && cache !== null) return null;
  return { ...rest, drop: bag ?? cache, carried: bag !== null };
}

export function readPatrol(raw: unknown): Patrol | null {
  if (!raw || typeof raw !== 'object') return null;
  const { rules, seed, formation, drop, carried, stamina } = raw as Partial<Patrol>;
  if (rules !== 4 && rules !== 5) return null;
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0) return null;
  if (formation !== null && formation !== 'fox/hawk' && formation !== 'hawk/fox') return null;
  if (drop !== null && drop !== 'A-17' && drop !== 'B-04') return null;
  if ((drop === null) !== (formation === null) || typeof carried !== 'boolean' || (carried && !drop)) return null;
  if (typeof stamina !== 'number' || !Number.isInteger(stamina) || stamina < 0 || stamina > 3 || (!carried && stamina !== 3)) return null;
  return { rules, seed, formation, drop, carried, stamina };
}
