import {
  GRID_SIZE,
  MAX_HULL,
  MAX_OVERHEAT,
  MAX_WAVES,
  type ActionPreviewV2,
  type Dir,
  type EnemyRoleV2,
  type EnemyUnitV2,
  type GamePhase,
  type GridPos,
  type RailBreachV2Action,
  type RailBreachV2Event,
  type RailBreachV2State,
} from './types';

const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export function heatMultiplier(overheat: number): number {
  switch (Math.max(0, Math.min(MAX_OVERHEAT, Math.floor(overheat)))) {
    case 0: return 1;
    case 1: return 1.5;
    case 2: return 2;
    case 3: return 3;
    default: return 4;
  }
}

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
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

export function computeEnemyIntentV2(
  role: EnemyRoleV2,
  pos: GridPos,
  playerPos: GridPos,
  fixedDir?: Dir,
): { intentDir: Dir; intentCells: readonly GridPos[]; baseDmg: number } {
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
    return { intentDir: dir, intentCells: cells, baseDmg: 2 };
  }
  const tx = pos.x + d.x;
  const ty = pos.y + d.y;
  return {
    intentDir: dir,
    intentCells: inBounds(tx, ty) ? [{ x: tx, y: ty }] : [],
    baseDmg: role === 'anchor' ? 1 : 2,
  };
}

function refreshIntents(enemies: readonly EnemyUnitV2[], playerPos: GridPos): EnemyUnitV2[] {
  return enemies.map((e) => ({
    ...e,
    ...computeEnemyIntentV2(e.role, { x: e.x, y: e.y }, playerPos, e.role === 'laser' ? e.intentDir : undefined),
  }));
}

function spawnWaveV2(
  wave: number,
  playerPos: GridPos,
  rngState: number,
  nextUnitId: number,
): { enemies: EnemyUnitV2[]; rngState: number; nextUnitId: number } {
  const roles: EnemyRoleV2[] =
    wave === 1
      ? ['pusher', 'anchor', 'laser']
      : wave === 2
        ? ['pusher', 'anchor', 'laser', 'pusher']
        : ['pusher', 'anchor', 'laser', 'anchor', 'laser'];
  const candidates: GridPos[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (Math.abs(x - playerPos.x) + Math.abs(y - playerPos.y) >= 2) candidates.push({ x, y });
    }
  }
  let curRng = rngState;
  let uid = nextUnitId;
  const enemies: EnemyUnitV2[] = [];
  for (const role of roles) {
    if (candidates.length === 0) break;
    const r = nextRng(curRng);
    curRng = r.next;
    const pos = candidates.splice(Math.floor(r.value * candidates.length), 1)[0]!;
    const hp = role === 'anchor' ? 4 : 3;
    enemies.push({
      id: uid++,
      role,
      x: pos.x,
      y: pos.y,
      hp,
      maxHp: hp,
      ...computeEnemyIntentV2(role, pos, playerPos),
    });
  }
  return { enemies, rngState: curRng, nextUnitId: uid };
}

export function createInitialRailBreachV2State(seed = 202): RailBreachV2State {
  const playerPos = { x: 2, y: 2 };
  const spawned = spawnWaveV2(1, playerPos, seed | 0, 1);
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
    overheat: 0,
    empowered: false,
    actionsThisTurn: 0,
    score: 0,
    totalKills: 0,
    autoVentCount: 0,
    peakOverheat: 0,
    relayKills: 0,
    nextUnitId: spawned.nextUnitId,
    enemies: spawned.enemies,
  };
}

/** 15s Signature Moment (?repro=climax): starts at overheat 2 with an anchor relay flanked by 2 foes + laser; pushing to 4x red zone wipes board & auto-vents! */
export function createClimaxReproStateV2(): RailBreachV2State {
  const playerPos = { x: 1, y: 2 };
  const raw: Array<{ id: number; role: EnemyRoleV2; x: number; y: number; hp: number; fixedDir?: Dir }> = [
    { id: 1, role: 'anchor', x: 3, y: 2, hp: 4 },
    { id: 2, role: 'pusher', x: 3, y: 1, hp: 3 },
    { id: 3, role: 'pusher', x: 3, y: 3, hp: 3 },
    { id: 4, role: 'laser', x: 4, y: 2, hp: 3, fixedDir: 'left' },
  ];
  const enemies: EnemyUnitV2[] = raw.map((u) => ({
    id: u.id,
    role: u.role,
    x: u.x,
    y: u.y,
    hp: u.hp,
    maxHp: u.hp,
    ...computeEnemyIntentV2(u.role, { x: u.x, y: u.y }, playerPos, u.fixedDir),
  }));
  return {
    seed: 902,
    rngState: 902,
    phase: 'play',
    wave: 2,
    turn: 3,
    hull: 4,
    maxHull: MAX_HULL,
    playerX: playerPos.x,
    playerY: playerPos.y,
    overheat: 2,
    empowered: true,
    actionsThisTurn: 2,
    score: 380,
    totalKills: 3,
    autoVentCount: 1,
    peakOverheat: 3,
    relayKills: 1,
    nextUnitId: 10,
    enemies,
  };
}

export function canStrikeTarget(player: GridPos, target: GridPos): boolean {
  const dx = Math.abs(target.x - player.x);
  const dy = Math.abs(target.y - player.y);
  const onLine = dx === 0 || dy === 0 || dx === dy;
  const dist = Math.max(dx, dy);
  return onLine && dist >= 1 && dist <= 3;
}

export function listAvailableRailBreachV2Actions(state: RailBreachV2State): RailBreachV2Action[] {
  if (state.phase !== 'play') return [{ kind: 'restart', seed: state.seed }];
  const actions: RailBreachV2Action[] = [];
  const occ = new Set(state.enemies.map((e) => `${e.x},${e.y}`));

  // Strikes against enemies in range (unlimited per turn while overheat < MAX_OVERHEAT or even at MAX_OVERHEAT up to 4 actions)
  if (state.actionsThisTurn < 5) {
    for (const e of state.enemies) {
      if (canStrikeTarget({ x: state.playerX, y: state.playerY }, { x: e.x, y: e.y })) {
        actions.push({ kind: 'strike', enemyId: e.id });
      }
    }
    for (const dir of DIRS) {
      const d = dirDelta(dir);
      for (let dist = 1; dist <= 2; dist++) {
        const nx = state.playerX + d.x * dist;
        const ny = state.playerY + d.y * dist;
        if (!inBounds(nx, ny) || occ.has(`${nx},${ny}`)) break;
        actions.push({ kind: 'dash', x: nx, y: ny });
      }
    }
  }

  if (state.overheat > 0) actions.push({ kind: 'vent' });
  actions.push({ kind: 'end_turn' });
  return actions;
}

export function predictEndTurnHullLoss(state: RailBreachV2State, heatOverride?: number): number {
  const heat = heatOverride ?? state.overheat;
  let loss = 0;
  for (const e of state.enemies) {
    const dmg = e.baseDmg + heat;
    const directHit = e.intentCells.some((c) => c.x === state.playerX && c.y === state.playerY);
    const splashHit =
      heat >= 3 &&
      e.intentCells.some((c) => Math.abs(c.x - state.playerX) <= 1 && Math.abs(c.y - state.playerY) <= 1);
    if (directHit) loss += dmg;
    else if (splashHit) loss += Math.max(1, Math.floor(dmg / 2));
  }
  return loss;
}

interface MutEnemyV2 {
  id: number;
  role: EnemyRoleV2;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  intentDir: Dir;
  intentCells: readonly GridPos[];
  baseDmg: number;
}

export function applyRailBreachV2Action(
  state: RailBreachV2State,
  action: RailBreachV2Action,
): {
  state: RailBreachV2State;
  events: RailBreachV2Event[];
  segments: Array<{ from: GridPos; to: GridPos; kind: 'strike' | 'relay' | 'dash' }>;
} {
  if (action.kind === 'restart') {
    return { state: createInitialRailBreachV2State(action.seed ?? state.seed), events: [], segments: [] };
  }
  if (state.phase !== 'play') return { state, events: [], segments: [] };

  const events: RailBreachV2Event[] = [];
  const segments: Array<{ from: GridPos; to: GridPos; kind: 'strike' | 'relay' | 'dash' }> = [];
  let enemies: MutEnemyV2[] = state.enemies.map((e) => ({ ...e }));
  let playerX = state.playerX;
  let playerY = state.playerY;
  let hull = state.hull;
  let overheat = state.overheat;
  let empowered = state.empowered;
  let actionsThisTurn = state.actionsThisTurn;
  let score = state.score;
  let totalKills = state.totalKills;
  let autoVentCount = state.autoVentCount;
  let peakOverheat = state.peakOverheat;
  let relayKills = state.relayKills;
  let step = 0;

  const findAt = (x: number, y: number): MutEnemyV2 | undefined => enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);

  if (action.kind === 'dash') {
    if (actionsThisTurn >= 5) return { state, events: [], segments: [] };
    const dist = Math.abs(action.x - playerX) + Math.abs(action.y - playerY);
    if (!inBounds(action.x, action.y) || dist < 1 || dist > 2 || (action.x !== playerX && action.y !== playerY) || findAt(action.x, action.y)) {
      return { state, events: [], segments: [] };
    }
    segments.push({ from: { x: playerX, y: playerY }, to: { x: action.x, y: action.y }, kind: 'dash' });
    playerX = action.x;
    playerY = action.y;
    overheat = Math.min(MAX_OVERHEAT, overheat + 1);
    peakOverheat = Math.max(peakOverheat, overheat);
    empowered = true;
    actionsThisTurn += 1;
    return {
      state: {
        ...state,
        playerX,
        playerY,
        overheat,
        empowered,
        actionsThisTurn,
        peakOverheat,
        enemies: refreshIntents(enemies, { x: playerX, y: playerY }),
      },
      events,
      segments,
    };
  }

  if (action.kind === 'strike') {
    if (actionsThisTurn >= 5) return { state, events: [], segments: [] };
    const target = enemies.find((e) => e.id === action.enemyId && e.hp > 0);
    if (!target || !canStrikeTarget({ x: playerX, y: playerY }, { x: target.x, y: target.y })) {
      return { state, events: [], segments: [] };
    }
    overheat = Math.min(MAX_OVERHEAT, overheat + 1);
    peakOverheat = Math.max(peakOverheat, overheat);
    actionsThisTurn += 1;
    const mult = heatMultiplier(overheat);
    const base = empowered ? 2 : 1;
    const dmg = Math.round(base * mult);
    empowered = false;
    let killsThisAction = 0;

    const hitEnemy = (u: MutEnemyV2, amount: number, viaRelay: boolean): void => {
      if (u.hp <= 0) return;
      u.hp = Math.max(0, u.hp - amount);
      if (u.hp <= 0) {
        killsThisAction += 1;
        totalKills += 1;
        if (viaRelay) relayKills += 1;
        score += viaRelay ? 170 : Math.round(100 * mult);
        events.push({ type: 'enemy_killed', id: u.id, at: { x: u.x, y: u.y }, viaRelay, step: step++ });
      }
    };

    segments.push({ from: { x: playerX, y: playerY }, to: { x: target.x, y: target.y }, kind: 'strike' });
    events.push({ type: 'strike', from: { x: playerX, y: playerY }, to: { x: target.x, y: target.y }, dmg, heat: overheat, step: step++ });
    hitEnemy(target, dmg, false);

    // Thermal anchor reflects 50% damage to orthogonal neighbors (spatial_rule)
    if (target.role === 'anchor') {
      const relayDmg = Math.max(1, Math.ceil(dmg * 0.6));
      const neighbors = enemies.filter(
        (e) => e.hp > 0 && e.id !== target.id && Math.abs(e.x - target.x) + Math.abs(e.y - target.y) === 1,
      );
      for (const nb of neighbors) {
        segments.push({ from: { x: target.x, y: target.y }, to: { x: nb.x, y: nb.y }, kind: 'relay' });
        events.push({ type: 'relay_arc', from: { x: target.x, y: target.y }, to: { x: nb.x, y: nb.y }, dmg: relayDmg, step: step++ });
        hitEnemy(nb, relayDmg, true);
      }
    }

    // High overheat (3x+) cleaves 1 orthogonal neighbor near target
    if (overheat >= 3) {
      const cleaveTarget = enemies.find(
        (e) => e.hp > 0 && e.id !== target.id && Math.abs(e.x - target.x) + Math.abs(e.y - target.y) === 1,
      );
      if (cleaveTarget) {
        const cleaveDmg = Math.max(1, Math.floor(dmg * 0.5));
        segments.push({ from: { x: target.x, y: target.y }, to: { x: cleaveTarget.x, y: cleaveTarget.y }, kind: 'relay' });
        events.push({ type: 'relay_arc', from: { x: target.x, y: target.y }, to: { x: cleaveTarget.x, y: cleaveTarget.y }, dmg: cleaveDmg, step: step++ });
        hitEnemy(cleaveTarget, cleaveDmg, true);
      }
    }

    // Knockback surviving target
    if (target.hp > 0) {
      const kbDist = overheat >= 2 ? 2 : 1;
      const dx = Math.sign(target.x - playerX);
      const dy = Math.sign(target.y - playerY);
      for (let i = 0; i < kbDist; i++) {
        const nx = target.x + dx;
        const ny = target.y + dy;
        if (!inBounds(nx, ny) || findAt(nx, ny) || (nx === playerX && ny === playerY)) {
          hitEnemy(target, 1, false);
          break;
        }
        target.x = nx;
        target.y = ny;
      }
    }

    enemies = enemies.filter((e) => e.hp > 0);

    // Climax Relief (resource_convert): board wipe OR 2+ kills at overheat >= 3 auto-vents to 0 & heals +1 hull
    if (enemies.length === 0 || (overheat >= 3 && killsThisAction >= 2)) {
      const prevHeat = overheat;
      overheat = 0;
      actionsThisTurn = 0;
      autoVentCount += 1;
      const healed = hull < MAX_HULL ? 1 : 0;
      hull = Math.min(MAX_HULL, hull + healed);
      score += 180;
      events.push({ type: 'auto_vent', prevHeat, healed, step: step++ });
    }

    let wave = state.wave;
    let phase: GamePhase = state.phase;
    let rngState = state.rngState;
    let nextUnitId = state.nextUnitId;
    if (enemies.length === 0) {
      events.push({ type: 'wave_cleared', wave });
      score += 250;
      if (wave >= MAX_WAVES) {
        phase = 'won';
        score += hull * 80;
      } else {
        wave += 1;
        const spawned = spawnWaveV2(wave, { x: playerX, y: playerY }, rngState, nextUnitId);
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
        hull,
        overheat,
        empowered,
        actionsThisTurn,
        score,
        totalKills,
        autoVentCount,
        peakOverheat,
        relayKills,
        nextUnitId,
        enemies,
      },
      events,
      segments,
    };
  }

  // vent or end_turn: drop overheat if vent, then enemies fire scaled by overheat!
  if (action.kind === 'vent') {
    overheat = Math.max(0, overheat - 2);
  }

  for (const e of [...enemies]) {
    if (e.hp <= 0) continue;
    const dmg = e.baseDmg + overheat;
    const directHit = e.intentCells.some((c) => c.x === playerX && c.y === playerY);
    const splashHit =
      overheat >= 3 &&
      e.intentCells.some((c) => Math.abs(c.x - playerX) <= 1 && Math.abs(c.y - playerY) <= 1);
    if (directHit) {
      hull = Math.max(0, hull - dmg);
      events.push({ type: 'player_hit', dmg, at: { x: playerX, y: playerY }, step: step++ });
    } else if (splashHit) {
      const sDmg = Math.max(1, Math.floor(dmg / 2));
      hull = Math.max(0, hull - sDmg);
      events.push({ type: 'player_hit', dmg: sDmg, at: { x: playerX, y: playerY }, step: step++ });
    } else if (e.role !== 'laser') {
      const d = dirDelta(bestDirToward({ x: e.x, y: e.y }, { x: playerX, y: playerY }));
      const nx = e.x + d.x;
      const ny = e.y + d.y;
      if (inBounds(nx, ny) && !(nx === playerX && ny === playerY) && !findAt(nx, ny)) {
        e.x = nx;
        e.y = ny;
      }
    }
    // Laser friendly fire still applies!
    if (e.role === 'laser') {
      for (const cell of e.intentCells) {
        const victim = findAt(cell.x, cell.y);
        if (victim && victim.id !== e.id) {
          victim.hp = Math.max(0, victim.hp - dmg);
          if (victim.hp <= 0) {
            totalKills += 1;
            score += 140;
            events.push({ type: 'enemy_killed', id: victim.id, at: cell, viaRelay: true, step: step++ });
          }
        }
      }
    }
  }

  enemies = enemies.filter((e) => e.hp > 0);
  overheat = Math.max(0, overheat - 1);
  actionsThisTurn = 0;
  empowered = false;
  let phase: GamePhase = hull <= 0 ? 'lost' : state.phase;
  let wave = state.wave;
  let rngState = state.rngState;
  let nextUnitId = state.nextUnitId;

  if (phase === 'play' && enemies.length === 0) {
    events.push({ type: 'wave_cleared', wave });
    score += 250;
    if (wave >= MAX_WAVES) {
      phase = 'won';
      score += hull * 80;
    } else {
      wave += 1;
      const spawned = spawnWaveV2(wave, { x: playerX, y: playerY }, rngState, nextUnitId);
      enemies = spawned.enemies.map((u) => ({ ...u }));
      rngState = spawned.rngState;
      nextUnitId = spawned.nextUnitId;
    }
  } else if (phase === 'play') {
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
      overheat,
      empowered,
      actionsThisTurn,
      score,
      totalKills,
      autoVentCount,
      peakOverheat,
      relayKills,
      nextUnitId,
      enemies,
    },
    events,
    segments,
  };
}

export function previewRailBreachV2Action(state: RailBreachV2State, action: RailBreachV2Action): ActionPreviewV2 {
  const out = applyRailBreachV2Action(state, action);
  if (out.state === state) {
    return {
      legal: false,
      reason: 'Action not legal',
      nextOverheat: state.overheat,
      nextMultiplier: heatMultiplier(state.overheat),
      killedIds: [],
      autoVentTriggered: false,
      hullDelta: 0,
      predictedEndTurnHullLoss: predictEndTurnHullLoss(state),
      segments: [],
    };
  }
  const killedIds = out.events
    .filter((e): e is Extract<RailBreachV2Event, { type: 'enemy_killed' }> => e.type === 'enemy_killed')
    .map((e) => e.id);
  const autoVentTriggered = out.events.some((e) => e.type === 'auto_vent');
  return {
    legal: true,
    nextOverheat: out.state.overheat,
    nextMultiplier: heatMultiplier(out.state.overheat),
    killedIds,
    autoVentTriggered,
    hullDelta: out.state.hull - state.hull,
    predictedEndTurnHullLoss: predictEndTurnHullLoss(out.state),
    segments: out.segments,
  };
}

export function findRailBreachV2Issues(state: RailBreachV2State): string[] {
  const issues: string[] = [];
  if (!inBounds(state.playerX, state.playerY)) issues.push('player out of bounds');
  if (state.hull < 0 || state.hull > state.maxHull) issues.push('hull out of bounds');
  if (state.overheat < 0 || state.overheat > MAX_OVERHEAT) issues.push('overheat out of bounds');
  const occ = new Set<string>([`${state.playerX},${state.playerY}`]);
  for (const e of state.enemies) {
    if (!inBounds(e.x, e.y)) issues.push(`enemy ${e.id} out of bounds`);
    if (e.hp <= 0) issues.push(`dead enemy ${e.id} retained`);
    const k = `${e.x},${e.y}`;
    if (occ.has(k)) issues.push(`overlapping unit at ${k}`);
    occ.add(k);
  }
  return issues;
}

export function validateRailBreachV2State(state: unknown): RailBreachV2State | null {
  if (typeof state !== 'object' || state === null) return null;
  const s = state as Partial<RailBreachV2State>;
  if (typeof s.playerX !== 'number' || typeof s.hull !== 'number' || typeof s.overheat !== 'number' || !Array.isArray(s.enemies)) {
    return null;
  }
  const full = s as RailBreachV2State;
  return findRailBreachV2Issues(full).length === 0 ? full : null;
}
