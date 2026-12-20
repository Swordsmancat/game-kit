import {
  GRID_SIZE,
  MAX_HULL,
  MAX_WAVES,
  type ActionPreview,
  type Dir,
  type EnemyRole,
  type EnemyUnit,
  type GamePhase,
  type GridPos,
  type ImpactMarker,
  type KillCause,
  type RailBreachAction,
  type RailBreachEvent,
  type RailBreachState,
  type TrajectorySegment,
} from './types';

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export function dirDelta(dir: Dir): GridPos {
  switch (dir) {
    case 'up': return { x: 0, y: -1 };
    case 'down': return { x: 0, y: 1 };
    case 'left': return { x: -1, y: 0 };
    case 'right': return { x: 1, y: 0 };
  }
}

export function inBounds(x: number, y: number): boolean {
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
    const intent = computeEnemyIntent(
      e.role,
      { x: e.x, y: e.y },
      playerPos,
      e.role === 'laser' ? e.intentDir : undefined,
    );
    return { ...e, ...intent };
  });
}

function buildUnit(
  id: number,
  role: EnemyRole,
  x: number,
  y: number,
  playerPos: GridPos,
  hpOverride?: number,
  fixedDir?: Dir,
): EnemyUnit {
  const hp = hpOverride ?? (role === 'shield' ? 3 : 2);
  const shield = role === 'shield' ? 1 : 0;
  const intent = computeEnemyIntent(role, { x, y }, playerPos, fixedDir);
  return { id, role, x, y, hp, maxHp: hp, shield, ...intent };
}

function spawnWave(
  wave: number,
  playerPos: GridPos,
  rngState: number,
  nextUnitId: number,
): { enemies: EnemyUnit[]; rngState: number; nextUnitId: number } {
  const roles: EnemyRole[] =
    wave === 1
      ? ['pusher', 'pusher', 'laser']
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
    enemies.push(buildUnit(uid++, role, pos.x, pos.y, playerPos));
  }
  return { enemies, rngState: curRng, nextUnitId: uid };
}

/**
 * Default seed (101) opens with a zero-text 1-click domino teaching board:
 * Player at (1,2) can immediately ram right into Pusher(2,2) -> slides into Pusher(4,2) -> double domino kill!
 * Meanwhile Laser(4,4) aims left along row 4 so the player learns laser friendly fire naturally.
 * Other seeds generate procedural waves so multi-seed simulation stays diverse.
 */
export function createInitialRailBreachState(seed = 101): RailBreachState {
  if (seed === 101) {
    const playerPos = { x: 1, y: 2 };
    const enemies: EnemyUnit[] = [
      buildUnit(1, 'pusher', 2, 2, playerPos, 2),
      buildUnit(2, 'pusher', 4, 2, playerPos, 3),
      buildUnit(3, 'laser', 4, 4, playerPos, 2, 'left'),
    ];
    return {
      seed,
      rngState: nextRng(seed | 0).next,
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
      nextUnitId: 4,
      enemies,
    };
  }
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
export function createClimaxReproState(): RailBreachState {
  const playerPos = { x: 0, y: 2 };
  const enemies: EnemyUnit[] = [
    buildUnit(1, 'shield', 2, 2, playerPos, 3),
    buildUnit(2, 'pusher', 3, 2, playerPos, 2),
    buildUnit(3, 'pusher', 3, 1, playerPos, 2),
    buildUnit(4, 'laser', 4, 3, playerPos, 2, 'left'),
  ];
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

export interface BoardAffordances {
  readonly ramTargets: readonly { readonly dir: Dir; readonly enemy: EnemyUnit; readonly stopPos: GridPos }[];
  readonly moveCells: readonly GridPos[];
  readonly pullTargets: readonly EnemyUnit[];
  readonly playerInDanger: boolean;
}

/** Pure helper for rendering clear, always-on board affordances so players never guess what is clickable. */
export function computeBoardAffordances(state: RailBreachState): BoardAffordances {
  if (state.phase !== 'play') {
    return { ramTargets: [], moveCells: [], pullTargets: [], playerInDanger: false };
  }
  const enemyAt = new Map<string, EnemyUnit>();
  for (const e of state.enemies) enemyAt.set(`${e.x},${e.y}`, e);

  const ramTargets: Array<{ dir: Dir; enemy: EnemyUnit; stopPos: GridPos }> = [];
  const moveCells: GridPos[] = [];

  for (const dir of DIRS) {
    const d = dirDelta(dir);
    let cx = state.playerX;
    let cy = state.playerY;
    for (let dist = 1; dist < GRID_SIZE; dist++) {
      const nx = state.playerX + d.x * dist;
      const ny = state.playerY + d.y * dist;
      if (!inBounds(nx, ny)) break;
      const hit = enemyAt.get(`${nx},${ny}`);
      if (hit) {
        ramTargets.push({ dir, enemy: hit, stopPos: { x: cx, y: cy } });
        break;
      }
      if (dist <= 2) moveCells.push({ x: nx, y: ny });
      cx = nx;
      cy = ny;
    }
  }

  const pullTargets: EnemyUnit[] = [];
  if (state.magnetCharge >= 2) {
    for (const e of state.enemies) {
      const pullDir = bestDirToward({ x: e.x, y: e.y }, { x: state.playerX, y: state.playerY });
      const d = dirDelta(pullDir);
      const nx = e.x + d.x;
      const ny = e.y + d.y;
      if (inBounds(nx, ny) && !(nx === state.playerX && ny === state.playerY) && !enemyAt.has(`${nx},${ny}`)) {
        pullTargets.push(e);
      }
    }
  }

  const playerInDanger = state.enemies.some((e) =>
    e.intentCells.some((c) => c.x === state.playerX && c.y === state.playerY),
  );
  return { ramTargets, moveCells, pullTargets, playerInDanger };
}

export function listAvailableRailBreachActions(state: RailBreachState): RailBreachAction[] {
  if (state.phase !== 'play') return [{ kind: 'restart', seed: state.seed }];
  const aff = computeBoardAffordances(state);
  const actions: RailBreachAction[] = [
    ...aff.ramTargets.map((r) => ({ kind: 'ram' as const, dir: r.dir })),
    ...aff.moveCells.map((c) => ({ kind: 'reposition' as const, x: c.x, y: c.y })),
    ...aff.pullTargets.map((e) => ({ kind: 'pull' as const, enemyId: e.id })),
    { kind: 'end_turn' },
  ];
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

export function applyRailBreachAction(
  state: RailBreachState,
  action: RailBreachAction,
): {
  state: RailBreachState;
  events: RailBreachEvent[];
  segments: TrajectorySegment[];
  impacts: ImpactMarker[];
} {
  if (action.kind === 'restart') {
    return {
      state: createInitialRailBreachState(action.seed ?? state.seed),
      events: [],
      segments: [],
      impacts: [],
    };
  }
  if (state.phase !== 'play') return { state, events: [], segments: [], impacts: [] };

  const events: RailBreachEvent[] = [];
  const segments: TrajectorySegment[] = [];
  const impacts: ImpactMarker[] = [];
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

  const findAt = (x: number, y: number): MutableEnemy | undefined =>
    enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);

  const damageEnemy = (target: MutableEnemy, dmg: number, cause: KillCause): void => {
    if (target.hp <= 0) return;
    const prevHp = target.hp;
    target.hp = Math.max(0, target.hp - dmg);
    events.push({
      type: 'collision',
      at: { x: target.x, y: target.y },
      dmg,
      targetId: target.id,
      cause,
      step: stepCounter++,
      chain: chainCount,
    });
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
      events.push({
        type: 'enemy_killed',
        id: target.id,
        at: { x: target.x, y: target.y },
        cause,
        step: stepCounter++,
      });
    }
  };

  const triggerShieldShockwave = (source: MutableEnemy): void => {
    if (source.shield <= 0) return;
    source.shield = 0;
    chainCount += 1;
    events.push({ type: 'shockwave', at: { x: source.x, y: source.y }, step: stepCounter++ });
    impacts.push({ at: { x: source.x, y: source.y }, label: '震荡波', kind: 'shockwave' });
    const neighbors = enemies.filter(
      (e) => e.hp > 0 && e.id !== source.id && Math.abs(e.x - source.x) <= 1 && Math.abs(e.y - source.y) <= 1,
    );
    for (const nb of neighbors) {
      const dx = Math.sign(nb.x - source.x);
      const dy = Math.sign(nb.y - source.y);
      const nx = nb.x + dx;
      const ny = nb.y + dy;
      if (!inBounds(nx, ny)) {
        impacts.push({ at: { x: nb.x, y: nb.y }, label: '撞墙 -2', kind: 'wall' });
        damageEnemy(nb, 2, 'ricochet');
      } else {
        const blocker = findAt(nx, ny);
        if (blocker) {
          impacts.push({ at: { x: nx, y: ny }, label: '连撞 -2', kind: 'ricochet' });
          damageEnemy(nb, 2, 'ricochet');
          damageEnemy(blocker, 2, 'ricochet');
        } else if (!(nx === playerX && ny === playerY)) {
          const from = { x: nb.x, y: nb.y };
          segments.push({ from, to: { x: nx, y: ny }, kind: 'shockwave' });
          events.push({ type: 'unit_slide', enemyId: nb.id, from, to: { x: nx, y: ny }, kind: 'shockwave', step: stepCounter++ });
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
      const slideKind = depth === 0 ? 'slide' : 'ricochet';
      segments.push({ from: start, to: { x: cx, y: cy }, kind: slideKind });
      events.push({ type: 'unit_slide', enemyId: unit.id, from: start, to: { x: cx, y: cy }, kind: slideKind, step: stepCounter++ });
      unit.x = cx;
      unit.y = cy;
    }

    if (hitBlocker) {
      chainCount += 1;
      const colDmg = depth === 0 ? 2 : 3;
      impacts.push({ at: { x: hitBlocker.x, y: hitBlocker.y }, label: `连撞 -${colDmg}`, kind: 'ricochet' });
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
        impacts.push({ at: { x: unit.x, y: unit.y }, label: '撞墙 -2', kind: 'wall' });
        damageEnemy(unit, 2, 'wall');
      }
    }
  };

  // Free tactical pull does NOT end turn
  if (action.kind === 'pull') {
    if (state.magnetCharge < 2) return { state, events: [], segments: [], impacts: [] };
    const target = enemies.find((e) => e.id === action.enemyId && e.hp > 0);
    if (!target) return { state, events: [], segments: [], impacts: [] };
    const pullDir = bestDirToward({ x: target.x, y: target.y }, { x: playerX, y: playerY });
    const d = dirDelta(pullDir);
    const nx = target.x + d.x;
    const ny = target.y + d.y;
    if (!inBounds(nx, ny) || (nx === playerX && ny === playerY) || findAt(nx, ny)) {
      return { state, events: [], segments: [], impacts: [] };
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
      impacts,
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
    if (!target) return { state, events: [], segments: [], impacts: [] };
    const pStart = { x: playerX, y: playerY };
    playerX = cx;
    playerY = cy;
    segments.push({ from: pStart, to: { x: playerX, y: playerY }, kind: 'dash' });
    events.push({ type: 'ram_dash', from: pStart, to: { x: playerX, y: playerY }, step: stepCounter++ });
    // Core toy: Ram deals 1 impact damage AND launches the target flying into walls/teammates!
    damageEnemy(target, 1, 'ram');
    if (target.hp > 0) {
      slideUnit(target, action.dir, 0);
    } else if (target.role === 'shield' && target.shield > 0) {
      triggerShieldShockwave(target);
    }
  } else if (action.kind === 'reposition') {
    const dist = Math.abs(action.x - playerX) + Math.abs(action.y - playerY);
    if (
      !inBounds(action.x, action.y) ||
      dist < 1 ||
      dist > 2 ||
      (action.x !== playerX && action.y !== playerY) ||
      findAt(action.x, action.y)
    ) {
      return { state, events: [], segments: [], impacts: [] };
    }
    const pStart = { x: playerX, y: playerY };
    playerX = action.x;
    playerY = action.y;
    segments.push({ from: pStart, to: { x: playerX, y: playerY }, kind: 'dash' });
    events.push({ type: 'ram_dash', from: pStart, to: { x: playerX, y: playerY }, step: stepCounter++ });
  }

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
          impacts.push({ at: cell, label: '激光友伤 -3', kind: 'laser' });
          damageEnemy(victim, e.intentDmg, 'laser_ff');
        }
      }
    } else {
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
          const from = { x: e.x, y: e.y };
          e.x = nx;
          e.y = ny;
          events.push({ type: 'enemy_move', enemyId: e.id, from, to: { x: nx, y: ny }, step: stepCounter++ });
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
    impacts,
  };
}

export function previewRailBreachAction(state: RailBreachState, action: RailBreachAction): ActionPreview {
  const out = applyRailBreachAction(state, action);
  if (out.state === state) {
    return {
      legal: false,
      reason: 'Action not legal',
      actionKind: action.kind,
      playerEndPos: { x: state.playerX, y: state.playerY },
      segments: [],
      impacts: [],
      killedIds: [],
      friendlyFireKills: 0,
      chainCount: 0,
      hullDelta: 0,
      scoreDelta: 0,
      displaced: [],
    };
  }
  const killedIds = out.events
    .filter((e): e is Extract<RailBreachEvent, { type: 'enemy_killed' }> => e.type === 'enemy_killed')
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
    actionKind: action.kind,
    playerEndPos: { x: out.state.playerX, y: out.state.playerY },
    segments: out.segments,
    impacts: out.impacts,
    killedIds,
    friendlyFireKills: out.state.friendlyFireKills - state.friendlyFireKills,
    chainCount: out.state.lastChain,
    hullDelta: out.state.hull - state.hull,
    scoreDelta: out.state.score - state.score,
    displaced,
  };
}

/**
 * Redraws hidden information from `seed`. The board is fully transparent (enemy intents are
 * telegraphed and resolved deterministically), so the only hidden part is `rngState`, which
 * places the next wave's spawns. Hide its initial seed until the restart action reveals it.
 */
export function resampleRailBreachHidden(state: RailBreachState, seed: number): RailBreachState {
  if (state.phase !== 'play') return state;
  return { ...state, seed, rngState: seed | 0 };
}

export function findRailBreachIssues(state: RailBreachState): string[] {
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

export function validateRailBreachState(state: unknown): RailBreachState | null {
  if (typeof state !== 'object' || state === null) return null;
  const s = state as Partial<RailBreachState>;
  if (
    typeof s.playerX !== 'number' ||
    typeof s.playerY !== 'number' ||
    typeof s.hull !== 'number' ||
    !Array.isArray(s.enemies)
  ) {
    return null;
  }
  const full = s as RailBreachState;
  return findRailBreachIssues(full).length === 0 ? full : null;
}
