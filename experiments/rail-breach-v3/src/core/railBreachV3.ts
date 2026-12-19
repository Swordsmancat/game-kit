import {
  BASE_CHRONO_EDITS,
  GRID_SIZE,
  MAX_HULL,
  MAX_WAVES,
  type ActionPreviewV3,
  type Dir,
  type EnemyRoleV3,
  type EnemyUnitV3,
  type GamePhase,
  type GridPos,
  type RailBreachV3Action,
  type RailBreachV3Event,
  type RailBreachV3State,
  type TimelineStepPreview,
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
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

export function computeEnemyIntentV3(
  role: EnemyRoleV3,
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
    intentDmg: role === 'bomber' ? 3 : 2,
  };
}

function refreshIntentsV3(enemies: readonly EnemyUnitV3[], playerPos: GridPos): EnemyUnitV3[] {
  return enemies.map((e) => ({
    ...e,
    ...computeEnemyIntentV3(e.role, { x: e.x, y: e.y }, playerPos, e.role === 'laser' ? e.intentDir : undefined),
  }));
}

function spawnWaveV3(
  wave: number,
  playerPos: GridPos,
  rngState: number,
  nextUnitId: number,
): { enemies: EnemyUnitV3[]; timeline: number[]; rngState: number; nextUnitId: number } {
  const roles: EnemyRoleV3[] =
    wave === 1
      ? ['laser', 'bomber', 'pusher']
      : wave === 2
        ? ['laser', 'bomber', 'pusher', 'anchor']
        : ['laser', 'bomber', 'bomber', 'pusher', 'anchor'];

  const candidates: GridPos[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (Math.abs(x - playerPos.x) + Math.abs(y - playerPos.y) >= 2) candidates.push({ x, y });
    }
  }
  let curRng = rngState;
  let uid = nextUnitId;
  const enemies: EnemyUnitV3[] = [];
  for (const role of roles) {
    if (candidates.length === 0) break;
    const r = nextRng(curRng);
    curRng = r.next;
    const pos = candidates.splice(Math.floor(r.value * candidates.length), 1)[0]!;
    const hp = role === 'laser' || role === 'anchor' ? 3 : 2;
    enemies.push({
      id: uid++,
      role,
      x: pos.x,
      y: pos.y,
      hp,
      maxHp: hp,
      lockedSlot: role === 'anchor',
      ...computeEnemyIntentV3(role, pos, playerPos),
    });
  }
  return { enemies, timeline: enemies.map((e) => e.id), rngState: curRng, nextUnitId: uid };
}

export function createInitialRailBreachV3State(seed = 303): RailBreachV3State {
  const playerPos = { x: 2, y: 2 };
  const spawned = spawnWaveV3(1, playerPos, seed | 0, 1);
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
    chronoEditsLeft: BASE_CHRONO_EDITS,
    bonusEditsNextTurn: 0,
    timeline: spawned.timeline,
    score: 0,
    totalKills: 0,
    friendlyFireKills: 0,
    bomberChainKills: 0,
    rewritesPerformed: 0,
    nextUnitId: spawned.nextUnitId,
    enemies: spawned.enemies,
  };
}

/** 15s Signature Moment (?repro=climax): Swap Bomber ahead of Boss Laser -> Bomber steps into laser line (2,2), Laser vaporizes Bomber -> 3x3 chain blast wipes frontline! */
export function createClimaxReproStateV3(): RailBreachV3State {
  const playerPos = { x: 2, y: 4 };
  const raw: Array<{ id: number; role: EnemyRoleV3; x: number; y: number; hp: number; fixedDir?: Dir }> = [
    { id: 1, role: 'laser', x: 4, y: 2, hp: 3, fixedDir: 'left' },
    { id: 2, role: 'bomber', x: 2, y: 1, hp: 2 },
    { id: 3, role: 'pusher', x: 1, y: 3, hp: 2 },
    { id: 4, role: 'anchor', x: 3, y: 2, hp: 3 },
  ];
  const enemies: EnemyUnitV3[] = raw.map((u) => ({
    id: u.id,
    role: u.role,
    x: u.x,
    y: u.y,
    hp: u.hp,
    maxHp: u.hp,
    lockedSlot: u.role === 'anchor',
    ...computeEnemyIntentV3(u.role, { x: u.x, y: u.y }, playerPos, u.fixedDir),
  }));
  return {
    seed: 903,
    rngState: 903,
    phase: 'play',
    wave: 2,
    turn: 3,
    hull: 4,
    maxHull: MAX_HULL,
    playerX: playerPos.x,
    playerY: playerPos.y,
    chronoEditsLeft: 2,
    bonusEditsNextTurn: 0,
    timeline: [1, 2, 3, 4],
    score: 360,
    totalKills: 3,
    friendlyFireKills: 1,
    bomberChainKills: 1,
    rewritesPerformed: 2,
    nextUnitId: 10,
    enemies,
  };
}

export function listAvailableRailBreachV3Actions(state: RailBreachV3State): RailBreachV3Action[] {
  if (state.phase !== 'play') return [{ kind: 'restart', seed: state.seed }];
  const actions: RailBreachV3Action[] = [];
  const occ = new Set(state.enemies.map((e) => `${e.x},${e.y}`));

  if (state.chronoEditsLeft > 0) {
    // Swap any two timeline slots
    for (let i = 0; i < state.timeline.length; i++) {
      for (let j = i + 1; j < state.timeline.length; j++) {
        actions.push({ kind: 'swap_slots', indexA: i, indexB: j });
      }
    }
    // Delay non-locked slots to end
    for (let i = 0; i < state.timeline.length - 1; i++) {
      const u = state.enemies.find((e) => e.id === state.timeline[i]);
      if (u && !u.lockedSlot) actions.push({ kind: 'delay_slot', index: i });
    }
    // Orthogonal 1-tile step to bait/dodge
    for (const dir of DIRS) {
      const d = dirDelta(dir);
      const nx = state.playerX + d.x;
      const ny = state.playerY + d.y;
      if (inBounds(nx, ny) && !occ.has(`${nx},${ny}`)) {
        actions.push({ kind: 'step', x: nx, y: ny });
      }
    }
  }

  actions.push({ kind: 'execute_timeline' });
  return actions;
}

interface MutEnemyV3 {
  id: number;
  role: EnemyRoleV3;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  intentDir: Dir;
  intentCells: readonly GridPos[];
  intentDmg: number;
  lockedSlot: boolean;
}

export function applyRailBreachV3Action(
  state: RailBreachV3State,
  action: RailBreachV3Action,
): {
  state: RailBreachV3State;
  events: RailBreachV3Event[];
  timelinePreview: TimelineStepPreview[];
} {
  if (action.kind === 'restart') {
    return { state: createInitialRailBreachV3State(action.seed ?? state.seed), events: [], timelinePreview: [] };
  }
  if (state.phase !== 'play') return { state, events: [], timelinePreview: [] };

  if (action.kind === 'swap_slots') {
    if (state.chronoEditsLeft <= 0) return { state, events: [], timelinePreview: [] };
    const { indexA, indexB } = action;
    if (
      indexA === indexB ||
      indexA < 0 ||
      indexB < 0 ||
      indexA >= state.timeline.length ||
      indexB >= state.timeline.length
    ) {
      return { state, events: [], timelinePreview: [] };
    }
    const nextTimeline = [...state.timeline];
    const tmp = nextTimeline[indexA]!;
    nextTimeline[indexA] = nextTimeline[indexB]!;
    nextTimeline[indexB] = tmp;
    return {
      state: {
        ...state,
        timeline: nextTimeline,
        chronoEditsLeft: state.chronoEditsLeft - 1,
        rewritesPerformed: state.rewritesPerformed + 1,
      },
      events: [],
      timelinePreview: [],
    };
  }

  if (action.kind === 'delay_slot') {
    if (state.chronoEditsLeft <= 0 || action.index < 0 || action.index >= state.timeline.length - 1) {
      return { state, events: [], timelinePreview: [] };
    }
    const actorId = state.timeline[action.index]!;
    const actor = state.enemies.find((e) => e.id === actorId);
    if (!actor || actor.lockedSlot) return { state, events: [], timelinePreview: [] };
    const nextTimeline = [...state.timeline];
    nextTimeline.splice(action.index, 1);
    nextTimeline.push(actorId);
    return {
      state: {
        ...state,
        timeline: nextTimeline,
        chronoEditsLeft: state.chronoEditsLeft - 1,
        rewritesPerformed: state.rewritesPerformed + 1,
      },
      events: [],
      timelinePreview: [],
    };
  }

  if (action.kind === 'step') {
    if (state.chronoEditsLeft <= 0) return { state, events: [], timelinePreview: [] };
    const dist = Math.abs(action.x - state.playerX) + Math.abs(action.y - state.playerY);
    if (!inBounds(action.x, action.y) || dist !== 1 || state.enemies.some((e) => e.x === action.x && e.y === action.y)) {
      return { state, events: [], timelinePreview: [] };
    }
    const refreshed = refreshIntentsV3(state.enemies, { x: action.x, y: action.y });
    return {
      state: {
        ...state,
        playerX: action.x,
        playerY: action.y,
        chronoEditsLeft: state.chronoEditsLeft - 1,
        enemies: refreshed,
      },
      events: [],
      timelinePreview: [],
    };
  }

  // execute_timeline: resolve every actor strictly in timeline order 0..N
  const events: RailBreachV3Event[] = [];
  const timelinePreview: TimelineStepPreview[] = [];
  let enemies: MutEnemyV3[] = state.enemies.map((e) => ({ ...e }));
  let playerX = state.playerX;
  let playerY = state.playerY;
  let hull = state.hull;
  let score = state.score;
  let totalKills = state.totalKills;
  let friendlyFireKills = state.friendlyFireKills;
  let bomberChainKills = state.bomberChainKills;
  let bonusEditsNextTurn = state.bonusEditsNextTurn;
  let stepCounter = 0;

  const findAt = (x: number, y: number): MutEnemyV3 | undefined => enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);

  const damageEnemy = (target: MutEnemyV3, dmg: number, cause: 'laser_ff' | 'bomber_blast' | 'shove'): void => {
    if (target.hp <= 0) return;
    target.hp = Math.max(0, target.hp - dmg);
    if (target.hp <= 0) {
      totalKills += 1;
      if (cause === 'laser_ff') {
        friendlyFireKills += 1;
        score += 180;
      } else if (cause === 'bomber_blast') {
        bomberChainKills += 1;
        score += 200;
      } else {
        score += 120;
      }
      if (target.role === 'anchor') bonusEditsNextTurn += 1;
      events.push({ type: 'enemy_killed', id: target.id, at: { x: target.x, y: target.y }, cause, step: stepCounter++ });
      // Bomber killed BEFORE its turn (or by fire) detonates in 3x3 blast! (trigger_rewrite)
      if (target.role === 'bomber') {
        events.push({ type: 'bomber_blast', actorId: target.id, at: { x: target.x, y: target.y }, step: stepCounter++ });
        if (Math.abs(playerX - target.x) <= 1 && Math.abs(playerY - target.y) <= 1) {
          hull = Math.max(0, hull - 2);
          events.push({ type: 'player_hit', dmg: 2, at: { x: playerX, y: playerY }, step: stepCounter++ });
        }
        const caught = enemies.filter(
          (e) => e.hp > 0 && e.id !== target.id && Math.abs(e.x - target.x) <= 1 && Math.abs(e.y - target.y) <= 1,
        );
        for (const victim of caught) {
          damageEnemy(victim, 3, 'bomber_blast');
        }
      }
    }
  };

  for (const actorId of state.timeline) {
    const actor = enemies.find((e) => e.id === actorId);
    if (!actor || actor.hp <= 0) continue;
    events.push({ type: 'slot_act', actorId: actor.id, role: actor.role, at: { x: actor.x, y: actor.y }, step: stepCounter++ });
    const hitCells: GridPos[] = [];

    if (actor.role === 'laser') {
      const cells = computeEnemyIntentV3('laser', { x: actor.x, y: actor.y }, { x: playerX, y: playerY }, actor.intentDir).intentCells;
      hitCells.push(...cells);
      events.push({ type: 'laser_fire', actorId: actor.id, from: { x: actor.x, y: actor.y }, cells, step: stepCounter++ });
      for (const c of cells) {
        if (c.x === playerX && c.y === playerY) {
          hull = Math.max(0, hull - actor.intentDmg);
          events.push({ type: 'player_hit', dmg: actor.intentDmg, at: c, step: stepCounter++ });
        }
        const victim = findAt(c.x, c.y);
        if (victim && victim.id !== actor.id) {
          damageEnemy(victim, actor.intentDmg, 'laser_ff');
        }
      }
    } else if (actor.role === 'bomber') {
      // Walks 1 tile toward player (may step right into laser line!)
      const dir = bestDirToward({ x: actor.x, y: actor.y }, { x: playerX, y: playerY });
      const d = dirDelta(dir);
      const nx = actor.x + d.x;
      const ny = actor.y + d.y;
      if (nx === playerX && ny === playerY) {
        hitCells.push({ x: playerX, y: playerY });
        damageEnemy(actor, actor.hp, 'bomber_blast');
      } else if (inBounds(nx, ny) && !findAt(nx, ny)) {
        actor.x = nx;
        actor.y = ny;
      }
    } else {
      // Pusher / Anchor: rushes 1 tile toward player and shoves whoever is in front
      const dir = bestDirToward({ x: actor.x, y: actor.y }, { x: playerX, y: playerY });
      const d = dirDelta(dir);
      const nx = actor.x + d.x;
      const ny = actor.y + d.y;
      if (nx === playerX && ny === playerY) {
        hitCells.push({ x: playerX, y: playerY });
        hull = Math.max(0, hull - actor.intentDmg);
        events.push({ type: 'player_hit', dmg: actor.intentDmg, at: { x: playerX, y: playerY }, step: stepCounter++ });
      } else if (inBounds(nx, ny)) {
        const blocker = findAt(nx, ny);
        if (blocker) {
          hitCells.push({ x: nx, y: ny });
          const sx = blocker.x + d.x;
          const sy = blocker.y + d.y;
          if (inBounds(sx, sy) && !findAt(sx, sy) && !(sx === playerX && sy === playerY)) {
            blocker.x = sx;
            blocker.y = sy;
          } else {
            damageEnemy(blocker, 2, 'shove');
          }
        } else {
          actor.x = nx;
          actor.y = ny;
        }
      }
    }
    timelinePreview.push({ actorId: actor.id, role: actor.role, movedTo: { x: actor.x, y: actor.y }, hitCells });
  }

  enemies = enemies.filter((e) => e.hp > 0);
  let wave = state.wave;
  let phase: GamePhase = hull <= 0 ? 'lost' : state.phase;
  let rngState = state.rngState;
  let nextUnitId = state.nextUnitId;
  let timeline = state.timeline.filter((id) => enemies.some((e) => e.id === id));

  if (phase === 'play' && enemies.length === 0) {
    events.push({ type: 'wave_cleared', wave });
    score += 250;
    if (wave >= MAX_WAVES) {
      phase = 'won';
      score += hull * 80;
    } else {
      wave += 1;
      hull = Math.min(MAX_HULL, hull + 1);
      const spawned = spawnWaveV3(wave, { x: playerX, y: playerY }, rngState, nextUnitId);
      enemies = spawned.enemies.map((u) => ({ ...u }));
      timeline = spawned.timeline;
      rngState = spawned.rngState;
      nextUnitId = spawned.nextUnitId;
    }
  } else if (phase === 'play') {
    enemies = refreshIntentsV3(enemies, { x: playerX, y: playerY }).map((u) => ({ ...u }));
  }

  const nextEdits = BASE_CHRONO_EDITS + bonusEditsNextTurn;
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
      chronoEditsLeft: nextEdits,
      bonusEditsNextTurn: 0,
      timeline,
      score,
      totalKills,
      friendlyFireKills,
      bomberChainKills,
      nextUnitId,
      enemies,
    },
    events,
    timelinePreview,
  };
}

export function previewRailBreachV3Action(state: RailBreachV3State, action: RailBreachV3Action): ActionPreviewV3 {
  const step1 = applyRailBreachV3Action(state, action);
  if (step1.state === state) {
    return { legal: false, reason: 'Action not legal', timelinePreview: [], killedIds: [], friendlyFireKills: 0, playerHullDelta: 0, scoreDelta: 0 };
  }
  const finalOut = action.kind === 'execute_timeline' ? step1 : applyRailBreachV3Action(step1.state, { kind: 'execute_timeline' });
  const killedIds = finalOut.events
    .filter((e): e is Extract<RailBreachV3Event, { type: 'enemy_killed' }> => e.type === 'enemy_killed')
    .map((e) => e.id);
  return {
    legal: true,
    timelinePreview: finalOut.timelinePreview,
    killedIds,
    friendlyFireKills: finalOut.state.friendlyFireKills - state.friendlyFireKills,
    playerHullDelta: finalOut.state.hull - state.hull,
    scoreDelta: finalOut.state.score - state.score,
  };
}

export function findRailBreachV3Issues(state: RailBreachV3State): string[] {
  const issues: string[] = [];
  if (!inBounds(state.playerX, state.playerY)) issues.push('player out of bounds');
  if (state.hull < 0 || state.hull > state.maxHull) issues.push('hull out of bounds');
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

export function validateRailBreachV3State(state: unknown): RailBreachV3State | null {
  if (typeof state !== 'object' || state === null) return null;
  const s = state as Partial<RailBreachV3State>;
  if (typeof s.playerX !== 'number' || typeof s.hull !== 'number' || !Array.isArray(s.timeline) || !Array.isArray(s.enemies)) {
    return null;
  }
  const full = s as RailBreachV3State;
  return findRailBreachV3Issues(full).length === 0 ? full : null;
}
