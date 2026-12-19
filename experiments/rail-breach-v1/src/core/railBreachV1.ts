import {
  GRID_SIZE,
  MAX_HULL,
  MAX_WAVES,
  type ActionPreviewV1,
  type Dir,
  type EnemyRole,
  type EnemyUnit,
  type GamePhase,
  type GridPos,
  type RailBreachV1Action,
  type RailBreachV1Event,
  type RailBreachV1State,
  type TrajectorySegment,
} from './types';

const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export function dirDelta(dir: Dir): GridPos {
  switch (dir) {
    case 'up': return { x: 0, y: -1 };
    case 'down': return { x: 0, y: 1 };
    case 'left': return { x: -1, y: 0 };
    case 'right': return { x: 1, y: 0 };
  }
}

function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

function nextRng(state: number): { value: number; next: number } {
  let t = (state + 0x6d2b79f5) | 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, next };
}

function bestDirToward(from: GridPos, to: GridPos): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

export function computeEnemyIntent(
  role: EnemyRole,
  pos: GridPos,
  playerPos: GridPos,
  fixedDir?: Dir,
): { intentDir: Dir; intentCells: readonly GridPos[]; intentDmg: number } {
  const dir = fixedDir ?? bestDirToward(pos, playerPos);
  const d = dirDelta(dir);
  if (role === 'laser') {
    const cells: GridPos[] = [];
    let cx = pos.x + d.x;
    let cy = pos.y + d.y;
    while (inBounds(cx, cy)) {
      cells.push({ x: cx, y: cy });
      cx += d.x;
      cy += d.y;
    }
    return { intentDir: dir, intentCells: cells, intentDmg: 3 };
  }
  if (role === 'shield') {
    const tx = pos.x + d.x;
    const ty = pos.y + d.y;
    return {
      intentDir: dir,
      intentCells: inBounds(tx, ty) ? [{ x: tx, y: ty }] : [],
      intentDmg: 2,
    };
  }
  const tx = pos.x + d.x;
  const ty = pos.y + d.y;
  return {
    intentDir: dir,
    intentCells: inBounds(tx, ty) ? [{ x: tx, y: ty }] : [],
    intentDmg: 2,
  };
}

function refreshIntents(enemies: readonly EnemyUnit[], playerPos: GridPos): EnemyUnit[] {
  return enemies.map((e) => {
    const intent = computeEnemyIntent(e.role, { x: e.x, y: e.y }, playerPos, e.role === 'laser' ? e.intentDir : undefined);
    return { ...e, ...intent };
  });
}

function spawnWave(
  wave: number,
  playerPos: GridPos,
  rngState: number,
  nextUnitId: number,
): { enemies: EnemyUnit[]; rngState: number; nextUnitId: number } {
  const roles: EnemyRole[] =
    wave === 1
      ? ['pusher', 'shield', 'laser']
      : wave === 2
        ? ['pusher', 'shield', 'laser', 'pusher']
        : ['pusher', 'shield', 'laser', 'laser', 'shield'];

  const occupied = new Set<string>([`${playerPos.x},${playerPos.y}`]);
  const candidates: GridPos[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const dist = Math.abs(x - playerPos.x) + Math.abs(y - playerPos.y);
      if (dist >= 2 && !occupied.has(`${x},${y}`)) candidates.push({ x, y });
    }
  }

  let curRng = rngState;
  let uid = nextUnitId;
  const enemies: EnemyUnit[] = [];

  for (const role of roles) {
    if (candidates.length === 0) break;
    const r = nextRng(curRng);
    curRng = r.next;
    const idx = Math.floor(r.value * candidates.length);
    const pos = candidates.splice(idx, 1)[0]!;
    const hp = role === 'shield' ? 3 : 2;
    const shield = role === 'shield' ? 1 : 0;
    const intent = computeEnemyIntent(role, pos, playerPos);
    enemies.push({
      id: uid++,
      role,
      x: pos.x,
      y: pos.y,
      hp,
      maxHp: hp,
      shield,
      ...intent,
    });
  }
  return { enemies, rngState: curRng, nextUnitId: uid };
}

export function createInitialRailBreachV1State(seed = 101): RailBreachV1State {
  const playerPos = { x: 2, y: 2 };
  const spawned = spawnWave(1, playerPos, seed | 0, 1);
  return {
    seed,
    rngState: spawned.rngState,
    phase: 'play',
    wave: 1,
    turn: 1,
    hull: MAX_HULL,
    maxHull: MAX_HULL,
    playerX: playerPos.x,
    playerY: playerPos.y,
    magnetCharge: 0,
    score: 0,
    totalKills: 0,
    friendlyFireKills: 0,
    ricochetKills: 0,
    maxChain: 0,
    lastChain: 0,
    nextUnitId: spawned.nextUnitId,
    enemies: spawned.enemies,
  };
}

/** 15s Signature Moment (?repro=climax): 1 ram right triggers shield 3x3 shockwave + ricochet + laser friendly-fire wipe. */
export function createClimaxReproStateV1(): RailBreachV1State {
  const playerPos = { x: 0, y: 2 };
  const raw: Array<{ id: number; role: EnemyRole; x: number; y: number; hp: number; shield: number; fixedDir?: Dir }> = [
    { id: 1, role: 'shield', x: 2, y: 2, hp: 3, shield: 1 },
    { id: 2, role: 'pusher', x: 3, y: 2, hp: 2, shield: 0 },
    { id: 3, role: 'pusher', x: 3, y: 1, hp: 2, shield: 0 },
    { id: 4, role: 'laser', x: 4, y: 3, hp: 2, shield: 0, fixedDir: 'left' },
  ];
  const enemies: EnemyUnit[] = raw.map((u) => {
    const intent = computeEnemyIntent(u.role, { x: u.x, y: u.y }, playerPos, u.fixedDir);
    return { id: u.id, role: u.role, x: u.x, y: u.y, hp: u.hp, maxHp: u.hp, shield: u.shield, ...intent };
  });
  return {
    seed: 901,
    rngState: 901,
    phase: 'play',
    wave: 2,
    turn: 3,
    hull: 4,
    maxHull: MAX_HULL,
    playerX: playerPos.x,
    playerY: playerPos.y,
    magnetCharge: 2,
    score: 420,
    totalKills: 3,
    friendlyFireKills: 1,
    ricochetKills: 1,
    maxChain: 2,
    lastChain: 0,
    nextUnitId: 10,
    enemies,
  };
}

export function listAvailableRailBreachV1Actions(state: RailBreachV1State): RailBreachV1Action[] {
  if (state.phase !== 'play') return [{ kind: 'restart', seed: state.seed }];
  const actions: RailBreachV1Action[] = [];
  const enemyAt = new Map<string, EnemyUnit>();
  for (const e of state.enemies) enemyAt.set(`${e.x},${e.y}`, e);

  // Ram directions that hit at least one enemy in line
  for (const dir of DIRS) {
    const d = dirDelta(dir);
    let cx = state.playerX + d.x;
    let cy = state.playerY + d.y;
    while (inBounds(cx, cy)) {
      if (enemyAt.has(`${cx},${cy}`)) {
        actions.push({ kind: 'ram', dir });
        break;
      }
      cx += d.x;
      cy += d.y;
    }
  }

  // Reposition 1-2 tiles orthogonally to empty cells
  for (const dir of DIRS) {
    const d = dirDelta(dir);
    for (let dist = 1; dist <= 2; dist++) {
      const nx = state.playerX + d.x * dist;
      const ny = state.playerY + d.y * dist;
      if (!inBounds(nx, ny) || enemyAt.has(`${nx},${ny}`)) break;
      actions.push({ kind: 'reposition', x: nx, y: ny });
    }
  }

  // Magnetic pull if charge >= 2
  if (state.magnetCharge >= 2) {
    for (const e of state.enemies) {
      const pullDir = bestDirToward({ x: e.x, y: e.y }, { x: state.playerX, y: state.playerY });
      const d = dirDelta(pullDir);
      const nx = e.x + d.x;
      const ny = e.y + d.y;
      if (inBounds(nx, ny) && !(nx === state.playerX && ny === state.playerY) && !enemyAt.has(`${nx},${ny}`)) {
        actions.push({ kind: 'pull', enemyId: e.id });
      }
    }
  }

  actions.push({ kind: 'end_turn' });
  return actions;
}

interface MutableEnemy {
  id: number;
  role: EnemyRole;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  intentDir: Dir;
  intentCells: readonly GridPos[];
  intentDmg: number;
}

export function applyRailBreachV1Action(
  state: RailBreachV1State,
  action: RailBreachV1Action,
): { state: RailBreachV1State; events: RailBreachV1Event[]; segments: TrajectorySegment[] } {
  if (action.kind === 'restart') {
    return { state: createInitialRailBreachV1State(action.seed ?? state.seed), events: [], segments: [] };
  }
  if (state.phase !== 'play') return { state, events: [], segments: [] };

  const events: RailBreachV1Event[] = [];
  const segments: TrajectorySegment[] = [];
  let enemies: MutableEnemy[] = state.enemies.map((e) => ({ ...e }));
  let playerX = state.playerX;
  let playerY = state.playerY;
  let hull = state.hull;
  let magnetCharge = state.magnetCharge;
  let score = state.score;
  let totalKills = state.totalKills;
  let friendlyFireKills = state.friendlyFireKills;
  let ricochetKills = state.ricochetKills;
  let chainCount = 0;
  let stepCounter = 0;

  const findAt = (x: number, y: number): MutableEnemy | undefined => enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);

  const damageEnemy = (target: MutableEnemy, dmg: number, cause: 'ram' | 'ricochet' | 'wall' | 'laser_ff'): void => {
    if (target.hp <= 0) return;
    const prevHp = target.hp;
    target.hp = Math.max(0, target.hp - dmg);
    events.push({ type: 'collision', at: { x: target.x, y: target.y }, dmg, targetId: target.id, step: stepCounter++, chain: chainCount });
    if (target.hp <= 0) {
      totalKills += 1;
      const overkill = Math.max(0, dmg - prevHp);
      if (overkill > 0) magnetCharge = Math.min(4, magnetCharge + 1);
      if (cause === 'laser_ff') {
        friendlyFireKills += 1;
        score += 180;
      } else if (cause === 'ricochet') {
        ricochetKills += 1;
        score += 150;
      } else {
        score += 100;
      }
      events.push({ type: 'enemy_killed', id: target.id, at: { x: target.x, y: target.y }, cause, step: stepCounter++ });
    }
  };

  const triggerShieldShockwave = (source: MutableEnemy): void => {
    if (source.shield <= 0) return;
    source.shield = 0;
    chainCount += 1;
    events.push({ type: 'shockwave', at: { x: source.x, y: source.y }, step: stepCounter++ });
    const neighbors = enemies.filter(
      (e) => e.hp > 0 && e.id !== source.id && Math.abs(e.x - source.x) <= 1 && Math.abs(e.y - source.y) <= 1,
    );
    for (const nb of neighbors) {
      const dx = Math.sign(nb.x - source.x);
      const dy = Math.sign(nb.y - source.y);
      const nx = nb.x + dx;
      const ny = nb.y + dy;
      if (!inBounds(nx, ny)) {
        damageEnemy(nb, 2, 'ricochet');
      } else {
        const blocker = findAt(nx, ny);
        if (blocker) {
          damageEnemy(nb, 2, 'ricochet');
          damageEnemy(blocker, 2, 'ricochet');
        } else if (!(nx === playerX && ny === playerY)) {
          segments.push({ from: { x: nb.x, y: nb.y }, to: { x: nx, y: ny }, kind: 'shockwave' });
          nb.x = nx;
          nb.y = ny;
          damageEnemy(nb, 1, 'ricochet');
        }
      }
    }
  };

  const slideUnit = (unit: MutableEnemy, dir: Dir, depth: number): void => {
    if (unit.hp <= 0 || depth > 3) return;
    const d = dirDelta(dir);
    const start = { x: unit.x, y: unit.y };
    let cx = unit.x;
    let cy = unit.y;
    let hitBlocker: MutableEnemy | undefined;
    let hitWall = false;

    while (true) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!inBounds(nx, ny)) {
        hitWall = true;
        break;
      }
      if (nx === playerX && ny === playerY) break;
      const other = findAt(nx, ny);
      if (other && other.id !== unit.id) {
        hitBlocker = other;
        break;
      }
      cx = nx;
      cy = ny;
    }

    if (cx !== start.x || cy !== start.y) {
      segments.push({ from: start, to: { x: cx, y: cy }, kind: depth === 0 ? 'slide' : 'ricochet' });
      unit.x = cx;
      unit.y = cy;
    }

    if (hitBlocker) {
      chainCount += 1;
      const colDmg = depth === 0 ? 2 : 3;
      if (unit.role === 'shield' && unit.shield > 0) triggerShieldShockwave(unit);
      if (hitBlocker.role === 'shield' && hitBlocker.shield > 0) triggerShieldShockwave(hitBlocker);
      damageEnemy(unit, colDmg, 'ricochet');
      damageEnemy(hitBlocker, colDmg, 'ricochet');
      if (hitBlocker.hp > 0) {
        slideUnit(hitBlocker, dir, depth + 1);
      }
    } else if (hitWall) {
      chainCount += 1;
      if (unit.role === 'shield' && unit.shield > 0) {
        triggerShieldShockwave(unit);
      } else {
        damageEnemy(unit, 1, 'wall');
      }
    }
  };

  // Free tactical pull does NOT end turn
  if (action.kind === 'pull') {
    if (state.magnetCharge < 2) return { state, events: [], segments: [] };
    const target = enemies.find((e) => e.id === action.enemyId && e.hp > 0);
    if (!target) return { state, events: [], segments: [] };
    const pullDir = bestDirToward({ x: target.x, y: target.y }, { x: playerX, y: playerY });
    const d = dirDelta(pullDir);
    const nx = target.x + d.x;
    const ny = target.y + d.y;
    if (!inBounds(nx, ny) || (nx === playerX && ny === playerY) || findAt(nx, ny)) {
      return { state, events: [], segments: [] };
    }
    const from = { x: target.x, y: target.y };
    target.x = nx;
    target.y = ny;
    magnetCharge -= 2;
    segments.push({ from, to: { x: nx, y: ny }, kind: 'slide' });
    events.push({ type: 'magnet_pull', enemyId: target.id, from, to: { x: nx, y: ny } });
    const refreshed = refreshIntents(enemies.filter((e) => e.hp > 0), { x: playerX, y: playerY });
    return {
      state: { ...state, magnetCharge, enemies: refreshed },
      events,
      segments,
    };
  }

  if (action.kind === 'ram') {
    const d = dirDelta(action.dir);
    let cx = playerX;
    let cy = playerY;
    let target: MutableEnemy | undefined;
    while (inBounds(cx + d.x, cy + d.y)) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      const found = findAt(nx, ny);
      if (found) {
        target = found;
        break;
      }
      cx = nx;
      cy = ny;
    }
    if (!target) return { state, events: [], segments: [] };
    const pStart = { x: playerX, y: playerY };
    playerX = cx;
    playerY = cy;
    if (pStart.x !== playerX || pStart.y !== playerY) {
      segments.push({ from: pStart, to: { x: playerX, y: playerY }, kind: 'dash' });
      events.push({ type: 'ram_dash', from: pStart, to: { x: playerX, y: playerY }, step: stepCounter++ });
    }
    damageEnemy(target, 2, 'ram');
    if (target.hp > 0) {
      slideUnit(target, action.dir, 0);
    } else if (target.role === 'shield' && target.shield > 0) {
      triggerShieldShockwave(target);
    }
  } else if (action.kind === 'reposition') {
    const dist = Math.abs(action.x - playerX) + Math.abs(action.y - playerY);
    if (!inBounds(action.x, action.y) || dist < 1 || dist > 2 || (action.x !== playerX && action.y !== playerY) || findAt(action.x, action.y)) {
      return { state, events: [], segments: [] };
    }
    const pStart = { x: playerX, y: playerY };
    playerX = action.x;
    playerY = action.y;
    segments.push({ from: pStart, to: { x: playerX, y: playerY }, kind: 'dash' });
  }

  // Remove dead before enemy resolution
  enemies = enemies.filter((e) => e.hp > 0);

  // Enemy phase: resolve telegraphed intents (lasers hit ANY unit including enemies!)
  for (const e of [...enemies]) {
    if (e.hp <= 0) continue;
    if (e.role === 'laser') {
      const cells = computeEnemyIntent('laser', { x: e.x, y: e.y }, { x: playerX, y: playerY }, e.intentDir).intentCells;
      events.push({ type: 'laser_fire', from: { x: e.x, y: e.y }, cells, step: stepCounter++ });
      if (cells.length > 0) {
        segments.push({ from: { x: e.x, y: e.y }, to: cells[cells.length - 1]!, kind: 'laser' });
      }
      for (const cell of cells) {
        if (cell.x === playerX && cell.y === playerY) {
          hull = Math.max(0, hull - e.intentDmg);
          events.push({ type: 'player_hit', dmg: e.intentDmg, at: cell, step: stepCounter++ });
        }
        const victim = findAt(cell.x, cell.y);
        if (victim && victim.id !== e.id) {
          chainCount += 1;
          damageEnemy(victim, e.intentDmg, 'laser_ff');
        }
      }
    } else {
      // Pusher / Shield melee hits player if player is in intent cell, else advances 1 tile toward player
      const hitPlayer = e.intentCells.some((c) => c.x === playerX && c.y === playerY);
      if (hitPlayer) {
        hull = Math.max(0, hull - e.intentDmg);
        events.push({ type: 'player_hit', dmg: e.intentDmg, at: { x: playerX, y: playerY }, step: stepCounter++ });
      } else {
        const stepDir = bestDirToward({ x: e.x, y: e.y }, { x: playerX, y: playerY });
        const d = dirDelta(stepDir);
        const nx = e.x + d.x;
        const ny = e.y + d.y;
        if (inBounds(nx, ny) && !(nx === playerX && ny === playerY) && !findAt(nx, ny)) {
          e.x = nx;
          e.y = ny;
        }
      }
    }
  }

  enemies = enemies.filter((e) => e.hp > 0);
  let wave = state.wave;
  let phase: GamePhase = state.phase;
  let rngState = state.rngState;
  let nextUnitId = state.nextUnitId;

  if (hull <= 0) {
    phase = 'lost';
  } else if (enemies.length === 0) {
    events.push({ type: 'wave_cleared', wave });
    score += 250;
    if (wave >= MAX_WAVES) {
      phase = 'won';
      score += hull * 80;
    } else {
      wave += 1;
      hull = Math.min(MAX_HULL, hull + 1);
      const spawned = spawnWave(wave, { x: playerX, y: playerY }, rngState, nextUnitId);
      enemies = spawned.enemies.map((u) => ({ ...u }));
      rngState = spawned.rngState;
      nextUnitId = spawned.nextUnitId;
    }
  } else {
    enemies = refreshIntents(enemies, { x: playerX, y: playerY }).map((u) => ({ ...u }));
  }

  return {
    state: {
      ...state,
      rngState,
      phase,
      wave,
      turn: state.turn + 1,
      hull,
      playerX,
      playerY,
      magnetCharge,
      score,
      totalKills,
      friendlyFireKills,
      ricochetKills,
      maxChain: Math.max(state.maxChain, chainCount),
      lastChain: chainCount,
      nextUnitId,
      enemies,
    },
    events,
    segments,
  };
}

export function previewRailBreachV1Action(state: RailBreachV1State, action: RailBreachV1Action): ActionPreviewV1 {
  const out = applyRailBreachV1Action(state, action);
  if (out.state === state) {
    return {
      legal: false,
      reason: 'Action not legal',
      segments: [],
      killedIds: [],
      friendlyFireKills: 0,
      chainCount: 0,
      hullDelta: 0,
      scoreDelta: 0,
      displaced: [],
    };
  }
  const killedIds = out.events
    .filter((e): e is Extract<RailBreachV1Event, { type: 'enemy_killed' }> => e.type === 'enemy_killed')
    .map((e) => e.id);
  const nextById = new Map(out.state.enemies.map((e) => [e.id, e]));
  const displaced: Array<{ id: number; to: GridPos }> = [];
  for (const prev of state.enemies) {
    const cur = nextById.get(prev.id);
    if (cur && (cur.x !== prev.x || cur.y !== prev.y)) {
      displaced.push({ id: cur.id, to: { x: cur.x, y: cur.y } });
    }
  }
  return {
    legal: true,
    segments: out.segments,
    killedIds,
    friendlyFireKills: out.state.friendlyFireKills - state.friendlyFireKills,
    chainCount: out.state.lastChain,
    hullDelta: out.state.hull - state.hull,
    scoreDelta: out.state.score - state.score,
    displaced,
  };
}

export function findRailBreachV1Issues(state: RailBreachV1State): string[] {
  const issues: string[] = [];
  if (!inBounds(state.playerX, state.playerY)) issues.push('player out of bounds');
  if (state.hull < 0 || state.hull > state.maxHull) issues.push('hull out of bounds');
  const occ = new Set<string>([`${state.playerX},${state.playerY}`]);
  for (const e of state.enemies) {
    if (!inBounds(e.x, e.y)) issues.push(`enemy ${e.id} out of bounds`);
    if (e.hp <= 0) issues.push(`dead enemy ${e.id} retained`);
    const key = `${e.x},${e.y}`;
    if (occ.has(key)) issues.push(`overlapping unit at ${key}`);
    occ.add(key);
  }
  return issues;
}

export function validateRailBreachV1State(state: unknown): RailBreachV1State | null {
  if (typeof state !== 'object' || state === null) return null;
  const s = state as Partial<RailBreachV1State>;
  if (typeof s.playerX !== 'number' || typeof s.playerY !== 'number' || typeof s.hull !== 'number' || !Array.isArray(s.enemies)) {
    return null;
  }
  const full = s as RailBreachV1State;
  return findRailBreachV1Issues(full).length === 0 ? full : null;
}
