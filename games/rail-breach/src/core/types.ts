export const GRID_SIZE = 5;
export const MAX_WAVES = 3;
export const MAX_HULL = 6;

export type Dir = 'up' | 'down' | 'left' | 'right';
export type EnemyRole = 'pusher' | 'shield' | 'laser';
export type GamePhase = 'play' | 'won' | 'lost';
export type KillCause = 'ram' | 'ricochet' | 'wall' | 'laser_ff';

export interface GridPos {
  readonly x: number;
  readonly y: number;
}

export interface EnemyUnit {
  readonly id: number;
  readonly role: EnemyRole;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly intentDir: Dir;
  readonly intentCells: readonly GridPos[];
  readonly intentDmg: number;
}

export interface RailBreachState {
  readonly seed: number;
  readonly rngState: number;
  readonly phase: GamePhase;
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly magnetCharge: number;
  readonly score: number;
  readonly totalKills: number;
  readonly friendlyFireKills: number;
  readonly ricochetKills: number;
  readonly maxChain: number;
  readonly lastChain: number;
  readonly nextUnitId: number;
  readonly enemies: readonly EnemyUnit[];
}

export type RailBreachAction =
  | { readonly kind: 'ram'; readonly dir: Dir }
  | { readonly kind: 'reposition'; readonly x: number; readonly y: number }
  | { readonly kind: 'pull'; readonly enemyId: number }
  | { readonly kind: 'end_turn' }
  | { readonly kind: 'restart'; readonly seed?: number };

export type RailBreachEvent =
  | { readonly type: 'ram_dash'; readonly from: GridPos; readonly to: GridPos; readonly step: number }
  | { readonly type: 'unit_slide'; readonly enemyId: number; readonly from: GridPos; readonly to: GridPos; readonly kind: 'slide' | 'ricochet' | 'shockwave'; readonly step: number }
  | { readonly type: 'collision'; readonly at: GridPos; readonly dmg: number; readonly targetId: number; readonly cause: KillCause; readonly step: number; readonly chain: number }
  | { readonly type: 'shockwave'; readonly at: GridPos; readonly step: number }
  | { readonly type: 'enemy_killed'; readonly id: number; readonly at: GridPos; readonly cause: KillCause; readonly step: number }
  | { readonly type: 'laser_fire'; readonly from: GridPos; readonly cells: readonly GridPos[]; readonly step: number }
  | { readonly type: 'enemy_move'; readonly enemyId: number; readonly from: GridPos; readonly to: GridPos; readonly step: number }
  | { readonly type: 'player_hit'; readonly dmg: number; readonly at: GridPos; readonly step: number }
  | { readonly type: 'magnet_pull'; readonly enemyId: number; readonly from: GridPos; readonly to: GridPos }
  | { readonly type: 'wave_cleared'; readonly wave: number };

export interface TrajectorySegment {
  readonly from: GridPos;
  readonly to: GridPos;
  readonly kind: 'dash' | 'slide' | 'ricochet' | 'shockwave' | 'laser';
}

export interface ImpactMarker {
  readonly at: GridPos;
  readonly label: string;
  readonly kind: 'wall' | 'ricochet' | 'shockwave' | 'laser';
}

export interface ActionPreview {
  readonly legal: boolean;
  readonly reason?: string;
  readonly actionKind: RailBreachAction['kind'];
  readonly playerEndPos: GridPos;
  readonly segments: readonly TrajectorySegment[];
  readonly impacts: readonly ImpactMarker[];
  readonly killedIds: readonly number[];
  readonly friendlyFireKills: number;
  readonly chainCount: number;
  readonly hullDelta: number;
  readonly scoreDelta: number;
  readonly displaced: readonly { readonly id: number; readonly to: GridPos }[];
}
