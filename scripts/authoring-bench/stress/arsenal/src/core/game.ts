import data from '../../content.json' with { type: 'json' };

const weapons = new Map(data.tables.weapons.map(weapon => [weapon.id, weapon.attack]));
const guard = data.tables.enemies.find(enemy => enemy.id === 'guard')!;
export type Attack = { kind: 'attack'; weapon: string };
export type Strike = { kind: 'strike'; target: 'player' | 'guard'; weapon: string; damage: number };
export type Duel = { playerHp: number; guardHp: number };

export function start(): Duel {
  return { playerHp: 600, guardHp: guard.hp };
}

export function legal(state: Duel, action: Attack) {
  return state.playerHp > 0 && state.guardHp > 0 && action.kind === 'attack' && weapons.has(action.weapon);
}

export function fight(state: Duel, action: Attack) {
  if (!legal(state, action)) throw new Error('当前无法使用这把武器');
  const events: Strike[] = [];
  function strike(target: Strike['target'], hp: number, weapon: string) {
    const damage = Math.min(hp, weapons.get(weapon)!);
    events.push({ kind: 'strike', target, weapon, damage });
    return hp - damage;
  }
  const guardHp = strike('guard', state.guardHp, action.weapon);
  const playerHp = guardHp ? strike('player', state.playerHp, guard.weapon) : state.playerHp;
  return { state: { guardHp, playerHp }, events };
}
