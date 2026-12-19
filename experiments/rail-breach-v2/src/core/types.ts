export const GRID_SIZE = 5;
export const MAX_WAVES = 3;
export const MAX_HULL = 6;
export const MAX_OVERHEAT = 4;

export type Dir = 'up' | 'down' | 'left' | 'right';
export type EnemyRoleV2 = 'pusher' | 'anchor' | 'laser';
export type GamePhase = 'play' | 'won' | 'lost';

export interface GridPos {
  readonly x: number;
  readonly y: number;
}

export interface EnemyUnitV2 {
  readonly id: number;
  readonly role: EnemyRoleV2;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly intentDir: Dir;
  readonly intentCells: readonly GridPos[];
  readonly baseDmg: number;
}

export interface RailBreachV2State {
  readonly seed: number;
  readonly rngState: number;
  readonly phase: GamePhase;
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly overheat: number;
  readonly empowered: boolean;
  readonly actionsThisTurn: number;
  readonly score: number;
  readonly totalKills: number;
  readonly autoVentCount: number;
  readonly peakOverheat: number;
  readonly relayKills: number;
  readonly nextUnitId: number;
  readonly enemies: readonly EnemyUnitV2[];
}

export type RailBreachV2Action =
  | { readonly kind: 'strike'; readonly enemyId: number }
  | { readonly kind: 'dash'; readonly x: number; readonly y: number }
  | { readonly kind: 'vent' }
  | { readonly kind: 'end_turn' }
  | { readonly kind: 'restart'; readonly seed?: number };

export type RailBreachV2Event =
  | { readonly type: 'strike'; readonly from: GridPos; readonly to: GridPos; readonly dmg: number; readonly heat: number; readonly step: number }
  | { readonly type: 'relay_arc'; readonly from: GridPos; readonly to: GridPos; readonly dmg: number; readonly step: number }
  | { readonly type: 'enemy_killed'; readonly id: number; readonly at: GridPos; readonly viaRelay: boolean; readonly step: number }
  | { readonly type: 'auto_vent'; readonly prevHeat: number; readonly healed: number; readonly step: number }
  | { readonly type: 'player_hit'; readonly dmg: number; readonly at: GridPos; readonly step: number }
  | { readonly type: 'wave_cleared'; readonly wave: number };

export interface ActionPreviewV2 {
  readonly legal: boolean;
  readonly reason?: string;
  readonly nextOverheat: number;
  readonly nextMultiplier: number;
  readonly killedIds: readonly number[];
  readonly autoVentTriggered: boolean;
  readonly hullDelta: number;
  readonly predictedEndTurnHullLoss: number;
  readonly segments: readonly { readonly from: GridPos; readonly to: GridPos; readonly kind: 'strike' | 'relay' | 'dash' }[];
}
