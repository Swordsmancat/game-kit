export const ARENA_W = 800;
export const ARENA_H = 500;

export type StormPhase = 'run' | 'tree' | 'won';

export type SectorId = 1 | 2 | 3 | 4;

export type SkillBranch = 'beam' | 'storm' | 'fleet' | 'sector';

export type StormNodeId =
  // Left branch: Laser & Arc (8)
  | 'beam_dmg'
  | 'multi_beam'
  | 'armor_pierce'
  | 'chain_arc'
  | 'arc_bounce'
  | 'crit_nova'
  | 'thermal_burn'
  | 'arc_time'
  // Middle branch: MagStorm & Overdrive (8)
  | 'ring_size'
  | 'magnet_pull'
  | 'overdrive_core'
  | 'combo_amp'
  | 'gold_nodes'
  | 'bit_value'
  | 'fusion_resonance'
  | 'vacuum_well'
  // Right branch: Fleet & Harvest (8)
  | 'run_time'
  | 'spawn_rate'
  | 'auto_drone'
  | 'drone_focus'
  | 'shield_breaker'
  | 'ram_drone'
  | 'auto_overdrive'
  | 'fleet_overclock'
  // Spine: Sector Contracts & Milestones (6)
  | 'boss_s1'
  | 'boss_s2'
  | 'twin_cannon'
  | 'boss_s3'
  | 'sector_dividend'
  | 'boss_s4';

export type SkillNodeTier = 'core' | 'keystone' | 'boss';

export interface StormSkillSpec {
  readonly id: StormNodeId;
  readonly branch: SkillBranch;
  readonly tier: SkillNodeTier;
  readonly name: string;
  readonly desc: string;
  readonly baseCost: number;
  readonly costGrowth: number;
  readonly maxLevel: number;
  readonly requires: readonly StormNodeId[];
  /** Pixel position on the center-out 1280x920 radial skill board */
  readonly tx: number;
  readonly ty: number;
  readonly accent: string;
}

export type GeoNodeKind =
  | 'normal'
  | 'gold'
  | 'mini'
  | 'armor'
  | 'volt'
  | 'brood'
  | 'fusion'
  | 'shield'
  | 'boss_drill'
  | 'boss_storm'
  | 'boss_twin'
  | 'boss_core';

export function isBossNodeKind(kind: GeoNodeKind): boolean {
  return kind === 'boss_drill' || kind === 'boss_storm' || kind === 'boss_twin' || kind === 'boss_core';
}

export interface GeoNode {
  readonly id: number;
  readonly kind: GeoNodeKind;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  readonly armor: number;
  readonly value: number;
  readonly hitFlash: number;
  readonly abilityTimer: number;
  readonly phaseFlag: boolean;
}

export interface BitParticle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly value: number;
  readonly color: string;
  readonly age: number;
}

export interface DroneUnit {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly beamToX: number | null;
  readonly beamToY: number | null;
  readonly isRam?: boolean;
}

export interface VisualZap {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly ttl: number;
}

export interface VisualRing {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly maxRadius: number;
  readonly color: string;
  readonly ttl: number;
}

export interface BurnZone {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly dps: number;
  readonly ttl: number;
}

export interface MagStormState {
  readonly seed: number;
  readonly rngStep: number;
  readonly phase: StormPhase;
  readonly endless: boolean;
  readonly activeSector: SectorId;
  readonly unlockedSector: SectorId;
  readonly defeatedBosses: Readonly<Record<SectorId, boolean>>;
  readonly runNumber: number;
  readonly bits: number;
  readonly runBits: number;
  readonly lifetimeBits: number;
  readonly totalDestroyed: number;
  readonly timeLeft: number;
  readonly maxTime: number;
  readonly cursorX: number;
  readonly cursorY: number;
  readonly overdriveCharge: number;
  readonly overdriveLeft: number;
  readonly comboCount: number;
  readonly comboTimer: number;
  readonly arcKillCounter: number;
  readonly arcTimeGranted: number;
  readonly ramSpawnTimer: number;
  readonly nextEntityId: number;
  readonly spawnAccum: number;
  readonly nodes: readonly GeoNode[];
  readonly particles: readonly BitParticle[];
  readonly drones: readonly DroneUnit[];
  readonly beams: readonly { readonly x: number; readonly y: number; readonly isSub?: boolean }[];
  readonly zaps: readonly VisualZap[];
  readonly rings: readonly VisualRing[];
  readonly burnZones: readonly BurnZone[];
  readonly skills: Readonly<Record<StormNodeId, number>>;
  readonly bossDefeated: boolean;
  readonly lastRunSummary: string;
}

export type MagStormAction =
  | { readonly kind: 'start_run' }
  | { readonly kind: 'step'; readonly dt: number; readonly cursorX: number; readonly cursorY: number }
  | { readonly kind: 'trigger_overdrive' }
  | { readonly kind: 'select_sector'; readonly sector: SectorId }
  | { readonly kind: 'buy'; readonly nodeId: StormNodeId }
  | { readonly kind: 'end_run_early' }
  | { readonly kind: 'continue_endless' }
  | { readonly kind: 'restart'; readonly seed?: number };

export type MagStormDomainEvent =
  | { readonly type: 'node_broken'; readonly kind: GeoNodeKind; readonly x: number; readonly y: number; readonly chain: boolean }
  | { readonly type: 'bit_collected'; readonly value: number }
  | { readonly type: 'overdrive_started'; readonly duration: number }
  | { readonly type: 'sector_unlocked'; readonly sector: SectorId }
  | { readonly type: 'skill_bought'; readonly nodeId: StormNodeId; readonly level: number; readonly cost: number }
  | { readonly type: 'run_finished'; readonly runBits: number; readonly bossDefeated: boolean };

export interface MagStormOutcome {
  readonly state: MagStormState;
  readonly events: readonly MagStormDomainEvent[];
}
