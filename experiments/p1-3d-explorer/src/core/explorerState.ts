/**
 * Pure deterministic 3D zone-exploration simulation (ZERO DOM, ZERO Three.js).
 * - Movement, camera yaw, occlusion-independent gameplay hitboxes, item pickup, cross-zone
 *   transitions, objective triggers, and quality-independent collision/trigger checks.
 * - Guarantees:
 *   1. Low frame rate cannot double-trigger objectives or pickups (state flags + fixed-step).
 *   2. Reloading a saved run never respawns already-collected items (`collectedItemIds`).
 *   3. Changing visual quality tier (`low` / `high`) never alters simulation bounds or triggers.
 *   4. Exiting mid-pickup-animation preserves exact `bag` count = 1.
 */

import type { HostStorageBridge } from '@game-kit/core';
import { createVersionedSaveStore, type VersionedSaveStore } from '@game-kit/plugin-runtime/pure';

export const EXPLORER_GAME_VERSION = '0.2.0';
export const EXPLORER_CONTENT_VERSION = 'explorer-c2';
export const EXPLORER_SAVE_FORMAT_VERSION = 2;
export const EXPLORER_SAVE_KEY = 'p1.3d.explorer.save.v1';

export type ExplorerZoneId = 'courtyard' | 'sanctum' | 'observatory';
export type QualityTier = 'low' | 'high';

export interface WorldItemDef {
  readonly id: string;
  readonly zone: ExplorerZoneId;
  readonly x: number;
  readonly z: number;
  readonly pickupRadius: number;
}

export interface ExplorerState {
  readonly seed: number;
  readonly tick: number;
  readonly zone: ExplorerZoneId;
  readonly x: number;
  readonly z: number;
  readonly cameraYaw: number;
  readonly bag: readonly string[];
  readonly collectedItemIds: readonly string[];
  readonly shrineActivated: boolean;
  readonly objectiveCompleted: boolean;
  readonly triggerCount: number;
}

export type ExplorerInput =
  | { readonly kind: 'step'; readonly moveX: number; readonly moveZ: number; readonly yawDelta: number; readonly stepSec: number }
  | { readonly kind: 'interact' }
  | { readonly kind: 'set_zone'; readonly zone: ExplorerZoneId };

export type ExplorerDomainEvent =
  | { readonly kind: 'item_picked_up'; readonly itemId: string; readonly bagCount: number }
  | { readonly kind: 'zone_changed'; readonly from: ExplorerZoneId; readonly to: ExplorerZoneId }
  | { readonly kind: 'shrine_activated' }
  | { readonly kind: 'objective_completed' };

export interface ExplorerOutcome {
  readonly state: ExplorerState;
  readonly events: readonly ExplorerDomainEvent[];
}

export const WORLD_ITEMS: readonly WorldItemDef[] = [
  { id: 'sun-shard', zone: 'courtyard', x: 3.0, z: 0.0, pickupRadius: 1.6 },
  { id: 'star-lens', zone: 'observatory', x: 25.0, z: 0.0, pickupRadius: 1.6 },
];

export const ZONE_PORTAL_X = 7.0;
export const OBSERVATORY_PORTAL_X = 21.0;
export const SANCTUM_SHRINE_POS = { x: 12.0, z: 0.0, radius: 1.8 } as const;
export const COURTYARD_ALTAR_POS = { x: -3.0, z: 0.0, radius: 1.8 } as const;
export const OBSERVATORY_BEACON_POS = { x: 26.5, z: 0.0, radius: 1.8 } as const;

export function createInitialExplorerState(seed = 303): ExplorerState {
  return {
    seed: seed >>> 0,
    tick: 0,
    zone: 'courtyard',
    x: 0,
    z: 0,
    cameraYaw: 0,
    bag: [],
    collectedItemIds: [],
    shrineActivated: false,
    objectiveCompleted: false,
    triggerCount: 0,
  };
}

export function stepExplorer(state: ExplorerState, input: ExplorerInput): ExplorerOutcome {
  if (input.kind === 'set_zone') {
    if (state.zone === input.zone) return { state, events: [] };
    return {
      state: { ...state, zone: input.zone },
      events: [{ kind: 'zone_changed', from: state.zone, to: input.zone }],
    };
  }

  if (input.kind === 'interact') {
    const events: ExplorerDomainEvent[] = [];
    let next = state;

    // 1. Item pickup check (idempotent via collectedItemIds so reload or repeat interact never duplicates).
    for (const item of WORLD_ITEMS) {
      if (item.zone !== next.zone) continue;
      if (next.collectedItemIds.includes(item.id)) continue;
      const dist = Math.hypot(next.x - item.x, next.z - item.z);
      if (dist <= item.pickupRadius) {
        const nextBag = [...next.bag, item.id];
        next = {
          ...next,
          bag: nextBag,
          collectedItemIds: [...next.collectedItemIds, item.id],
        };
        events.push({ kind: 'item_picked_up', itemId: item.id, bagCount: nextBag.length });
      }
    }

    // 2. Sanctum shrine trigger (requires sun-shard, fires strictly once).
    if (
      next.zone === 'sanctum' &&
      !next.shrineActivated &&
      next.bag.includes('sun-shard') &&
      Math.hypot(next.x - SANCTUM_SHRINE_POS.x, next.z - SANCTUM_SHRINE_POS.z) <= SANCTUM_SHRINE_POS.radius
    ) {
      next = {
        ...next,
        shrineActivated: true,
        triggerCount: next.triggerCount + 1,
      };
      events.push({ kind: 'shrine_activated' });
    }

    // 3. Return to courtyard altar to complete objective (fires strictly once).
    if (
      next.zone === 'courtyard' &&
      next.shrineActivated &&
      !next.objectiveCompleted &&
      Math.hypot(next.x - COURTYARD_ALTAR_POS.x, next.z - COURTYARD_ALTAR_POS.z) <= COURTYARD_ALTAR_POS.radius
    ) {
      next = {
        ...next,
        objectiveCompleted: true,
        triggerCount: next.triggerCount + 1,
      };
      events.push({ kind: 'objective_completed' });
    }

    return { state: next, events };
  }

  // Fixed-step movement & zone crossing
  const speed = 6.0;
  const mag = Math.hypot(input.moveX, input.moveZ);
  const nx = mag > 1 ? input.moveX / mag : input.moveX;
  const nz = mag > 1 ? input.moveZ / mag : input.moveZ;

  const x = Math.max(-6.5, Math.min(30.5, state.x + nx * speed * input.stepSec));
  const z = Math.max(-6.5, Math.min(6.5, state.z + nz * speed * input.stepSec));
  const cameraYaw = state.cameraYaw + input.yawDelta;
  const nextZone: ExplorerZoneId =
    x >= OBSERVATORY_PORTAL_X ? 'observatory' : x >= ZONE_PORTAL_X ? 'sanctum' : 'courtyard';

  const events: ExplorerDomainEvent[] = [];
  if (nextZone !== state.zone) {
    events.push({ kind: 'zone_changed', from: state.zone, to: nextZone });
  }

  let next: ExplorerState = {
    ...state,
    tick: state.tick + 1,
    zone: nextZone,
    x,
    z,
    cameraYaw,
  };

  // Auto-trigger sanctum shrine on proximity (guarded by !shrineActivated so low FPS never double-triggers).
  if (
    next.zone === 'sanctum' &&
    !next.shrineActivated &&
    next.bag.includes('sun-shard') &&
    Math.hypot(next.x - SANCTUM_SHRINE_POS.x, next.z - SANCTUM_SHRINE_POS.z) <= SANCTUM_SHRINE_POS.radius
  ) {
    next = {
      ...next,
      shrineActivated: true,
      triggerCount: next.triggerCount + 1,
    };
    events.push({ kind: 'shrine_activated' });
  }

  // Auto-complete objective upon returning to courtyard altar after shrine activation.
  if (
    next.zone === 'courtyard' &&
    next.shrineActivated &&
    !next.objectiveCompleted &&
    Math.hypot(next.x - COURTYARD_ALTAR_POS.x, next.z - COURTYARD_ALTAR_POS.z) <= COURTYARD_ALTAR_POS.radius
  ) {
    next = {
      ...next,
      objectiveCompleted: true,
      triggerCount: next.triggerCount + 1,
    };
    events.push({ kind: 'objective_completed' });
  }

  return { state: next, events };
}

export function validateExplorerState(candidate: unknown): ExplorerState | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const r = candidate as Record<string, unknown>;
  if (
    typeof r.seed !== 'number' ||
    typeof r.tick !== 'number' ||
    (r.zone !== 'courtyard' && r.zone !== 'sanctum' && r.zone !== 'observatory') ||
    typeof r.x !== 'number' ||
    typeof r.z !== 'number' ||
    typeof r.cameraYaw !== 'number' ||
    !Array.isArray(r.bag) ||
    !Array.isArray(r.collectedItemIds) ||
    typeof r.shrineActivated !== 'boolean' ||
    typeof r.objectiveCompleted !== 'boolean' ||
    typeof r.triggerCount !== 'number'
  ) {
    return null;
  }
  return candidate as ExplorerState;
}

const EXPLORER_ITEM_RENAMES: Readonly<Record<string, string>> = {
  'old-sun-shard': 'sun-shard',
};
const VALID_EXPLORER_ITEM_IDS = new Set(WORLD_ITEMS.map((i) => i.id));

export function migrateExplorerSaveV1ToV2(rawV1: unknown): ExplorerState {
  if (typeof rawV1 !== 'object' || rawV1 === null || Array.isArray(rawV1)) {
    throw new Error('Explorer v1 save is not an object');
  }
  const r = rawV1 as Record<string, unknown>;
  const rawZone = r.zone;
  const zone: ExplorerZoneId =
    rawZone === 'courtyard' || rawZone === 'sanctum' || rawZone === 'observatory'
      ? rawZone
      : 'courtyard';
  const mapItems = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return [];
    const out: string[] = [];
    for (const v of arr) {
      if (typeof v !== 'string') continue;
      const mapped = EXPLORER_ITEM_RENAMES[v] ?? v;
      if (VALID_EXPLORER_ITEM_IDS.has(mapped) && !out.includes(mapped)) out.push(mapped);
    }
    return out;
  };
  return {
    seed: typeof r.seed === 'number' ? r.seed : 303,
    tick: typeof r.tick === 'number' ? r.tick : 0,
    zone,
    x: typeof r.x === 'number' ? Math.max(-6.5, Math.min(30.5, r.x)) : 0,
    z: typeof r.z === 'number' ? Math.max(-6.5, Math.min(6.5, r.z)) : 0,
    cameraYaw: typeof r.cameraYaw === 'number' ? r.cameraYaw : 0,
    bag: mapItems(r.bag),
    collectedItemIds: mapItems(r.collectedItemIds),
    shrineActivated: Boolean(r.shrineActivated),
    objectiveCompleted: Boolean(r.objectiveCompleted),
    triggerCount: typeof r.triggerCount === 'number' ? r.triggerCount : 0,
  };
}

export function createExplorerSaveStore(options: {
  readonly key?: string;
  readonly getStorage?: () => HostStorageBridge | null;
} = {}): VersionedSaveStore<ExplorerState> {
  return createVersionedSaveStore<ExplorerState>({
    key: options.key ?? EXPLORER_SAVE_KEY,
    formatVersion: EXPLORER_SAVE_FORMAT_VERSION,
    gameVersion: EXPLORER_GAME_VERSION,
    contentVersion: EXPLORER_CONTENT_VERSION,
    migrations: { 1: migrateExplorerSaveV1ToV2 },
    validate: validateExplorerState,
    getStorage: options.getStorage,
  });
}
