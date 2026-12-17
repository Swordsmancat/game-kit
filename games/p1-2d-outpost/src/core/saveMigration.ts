/**
 * Single authoritative save store factory & v1 -> v2 migration for 2D Outpost.
 * Shared by the real game (`src/main.ts`), unit tests, and E2E verification.
 */
import type { HostStorageBridge } from '@game-kit/core';
import { createVersionedSaveStore, type VersionedSaveStore } from '@game-kit/plugin-runtime/pure';
import { OUTPOST_CONTENT_VERSION, OUTPOST_ITEMS, OUTPOST_QUESTS } from './contentCatalog';
import { validateOutpostState, type OutpostState, type ShopOffer } from './outpostState';

export const OUTPOST_SAVE_FORMAT_VERSION = 2;
export const OUTPOST_GAME_VERSION = '0.2.0';

const ITEM_RENAMES: Readonly<Record<string, string>> = {
  'old-compass': 'relic-compass',
  'legacy-flask': 'ember-flask',
};

const VALID_SECTORS: Readonly<Record<string, true>> = {
  'frontier-alpha': true,
  'frontier-beta': true,
  'citadel-core': true,
};
const VALID_ITEM_IDS = new Set(OUTPOST_ITEMS.map((i) => i.id));
const VALID_QUEST_IDS = new Set(OUTPOST_QUESTS.map((q) => q.id));

export type OutpostStateV2 = OutpostState;

export function migrateOutpostSaveV1ToV2(rawV1: unknown): OutpostState {
  if (typeof rawV1 !== 'object' || rawV1 === null || Array.isArray(rawV1)) {
    throw new Error('v1 save state is not an object');
  }
  const r = rawV1 as Record<string, unknown>;
  if (typeof r.seed !== 'number' || typeof r.gold !== 'number' || !Array.isArray(r.bag)) {
    throw new Error('v1 save missing required core fields');
  }

  const migrationLog: string[] = [];
  let gold = r.gold;
  const nextBag: string[] = [];
  for (const rawId of r.bag) {
    if (typeof rawId !== 'string') continue;
    const mapped = ITEM_RENAMES[rawId] ?? rawId;
    if (mapped !== rawId) {
      migrationLog.push(`renamed_item:${rawId}->${mapped}`);
    }
    if (VALID_ITEM_IDS.has(mapped)) {
      if (!nextBag.includes(mapped)) nextBag.push(mapped);
    } else {
      gold += 10;
      migrationLog.push(`deleted_item_compensated:${rawId}`);
    }
  }

  const rawSector = typeof r.sectorId === 'string' ? r.sectorId : 'frontier-alpha';
  const sectorId = rawSector in VALID_SECTORS ? rawSector : 'frontier-alpha';
  if (sectorId !== rawSector) {
    migrationLog.push(`missing_sector_fallback:${rawSector}->${sectorId}`);
  }

  const rawQuest = typeof r.activeQuestId === 'string' ? r.activeQuestId : null;
  let activeQuestId: string | null = rawQuest;
  if (rawQuest && !VALID_QUEST_IDS.has(rawQuest)) {
    activeQuestId = 'quest-001';
    migrationLog.push(`incomplete_quest_rebound:${rawQuest}->quest-001`);
  }

  const rawShop = Array.isArray(r.shop) ? r.shop : [];
  const shop: ShopOffer[] = rawShop.map((o) => {
    const rec = (typeof o === 'object' && o !== null ? o : {}) as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : '';
    const def = OUTPOST_ITEMS.find((item) => item.id === id);
    return {
      id,
      nameKey: typeof rec.nameKey === 'string' ? rec.nameKey : (def?.nameKey ?? id),
      cost: typeof rec.cost === 'number' ? rec.cost : (def?.cost ?? 0),
      scoreBonus: typeof rec.scoreBonus === 'number' ? rec.scoreBonus : (def?.scoreBonus ?? 0),
      requires: Array.isArray(rec.requires) ? (rec.requires as string[]) : (def?.requires ?? []),
      sold: Boolean(rec.sold),
    };
  });

  return {
    ...(r as unknown as OutpostState),
    runId: typeof r.runId === 'string' ? r.runId : `run-${r.seed >>> 0}-migrated`,
    gold,
    bag: nextBag,
    shop,
    pendingSettlement: null,
    sectorId,
    activeQuestId,
    migrationLog,
  };
}

export const validateOutpostStateV2 = validateOutpostState;

export function createOutpostSaveStore(options: {
  readonly key?: string;
  readonly getStorage?: () => HostStorageBridge | null;
} = {}): VersionedSaveStore<OutpostState> {
  return createVersionedSaveStore<OutpostState>({
    key: options.key ?? 'p1.outpost2d.run.v1',
    formatVersion: OUTPOST_SAVE_FORMAT_VERSION,
    gameVersion: OUTPOST_GAME_VERSION,
    contentVersion: OUTPOST_CONTENT_VERSION,
    migrations: { 1: migrateOutpostSaveV1ToV2 },
    validate: validateOutpostState,
    getStorage: options.getStorage,
  });
}
