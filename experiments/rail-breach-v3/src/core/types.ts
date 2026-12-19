export const GRID_SIZE = 5;
export const MAX_WAVES = 3;
export const MAX_HULL = 6;
export const BASE_CHRONO_EDITS = 2;

export type Dir = 'up' | 'down' | 'left' | 'right';
export type EnemyRoleV3 = 'bomber' | 'laser' | 'pusher' | 'anchor';
export type GamePhase = 'play' | 'won' | 'lost';

export interface GridPos {
  readonly x: number;
  readonly y: number;
}

export interface EnemyUnitV3 {
  readonly id: number;
  readonly role: EnemyRoleV3;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly intentDir: Dir;
  readonly intentCells: readonly GridPos[];
  readonly intentDmg: number;
  readonly lockedSlot: boolean;
}

export interface RailBreachV3State {
  readonly seed: number;
  readonly rngState: number;
  readonly phase: GamePhase;
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly chronoEditsLeft: number;
  readonly bonusEditsNextTurn: number;
  /** Ordered actor queue (enemy IDs) resolved strictly 0 -> N on execute_timeline. */
  readonly timeline: readonly number[];
  readonly score: number;
  readonly totalKills: number;
  readonly friendlyFireKills: number;
  readonly bomberChainKills: number;
  readonly rewritesPerformed: number;
  readonly nextUnitId: number;
  readonly enemies: readonly EnemyUnitV3[];
}

export type RailBreachV3Action =
  | { readonly kind: 'swap_slots'; readonly indexA: number; readonly indexB: number }
  | { readonly kind: 'delay_slot'; readonly index: number }
  | { readonly kind: 'step'; readonly x: number; readonly y: number }
  | { readonly kind: 'execute_timeline' }
  | { readonly kind: 'restart'; readonly seed?: number };

export type RailBreachV3Event =
  | { readonly type: 'slot_act'; readonly actorId: number; readonly role: EnemyRoleV3; readonly at: GridPos; readonly step: number }
  | { readonly type: 'laser_fire'; readonly actorId: number; readonly from: GridPos; readonly cells: readonly GridPos[]; readonly step: number }
  | { readonly type: 'bomber_blast'; readonly actorId: number; readonly at: GridPos; readonly step: number }
  | { readonly type: 'enemy_killed'; readonly id: number; readonly at: GridPos; readonly cause: 'laser_ff' | 'bomber_blast' | 'shove'; readonly step: number }
  | { readonly type: 'player_hit'; readonly dmg: number; readonly at: GridPos; readonly step: number }
  | { readonly type: 'wave_cleared'; readonly wave: number };

export interface TimelineStepPreview {
  readonly actorId: number;
  readonly role: EnemyRoleV3;
  readonly movedTo: GridPos;
  readonly hitCells: readonly GridPos[];
}

export interface ActionPreviewV3 {
  readonly legal: boolean;
  readonly reason?: string;
  readonly timelinePreview: readonly TimelineStepPreview[];
  readonly killedIds: readonly number[];
  readonly friendlyFireKills: number;
  readonly playerHullDelta: number;
  readonly scoreDelta: number;
}
