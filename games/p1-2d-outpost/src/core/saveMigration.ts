/**
 * Pure v1 -> v2 save migration for 2D Outpost.
 * Handles:
 * - Content renames (e.g. `old-compass` -> `relic-compass`)
 * - Deleted items (removed from bag + 10 gold compensation per removed item)
 * - Missing map/sector (falls back to `'frontier-alpha'`)
 * - Incomplete quests (normalized to valid quest ID or cleared)
 */
import { OUTPOST_ITEMS, OUTPOST_QUESTS } from './contentCatalog';
import type { OutpostState } from './outpostState';

export const OUTPOST_SAVE_FORMAT_VERSION = 2;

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

export interface OutpostStateV2 extends OutpostState {
  readonly sectorId: string;
  readonly activeQuestId: string | null;
  readonly migrationLog: readonly string[];
}

export function migrateOutpostSaveV1ToV2(rawV1: unknown): OutpostStateV2 {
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

  return {
    ...(r as unknown as OutpostState),
    gold,
    bag: nextBag,
    sectorId,
    activeQuestId,
    migrationLog,
  };
}

export function validateOutpostStateV2(candidate: unknown): OutpostStateV2 | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const r = candidate as Record<string, unknown>;
  if (
    typeof r.seed !== 'number' ||
    (r.phase !== 'opening' && r.phase !== 'playing' && r.phase !== 'settled') ||
    typeof r.turn !== 'number' ||
    typeof r.maxTurns !== 'number' ||
    typeof r.gold !== 'number' ||
    typeof r.hull !== 'number' ||
    typeof r.score !== 'number' ||
    !Array.isArray(r.bag) ||
    !Array.isArray(r.shop) ||
    typeof r.settledRewardGranted !== 'boolean' ||
    typeof r.sectorId !== 'string' ||
    !Array.isArray(r.migrationLog)
  ) {
    return null;
  }
  return candidate as OutpostStateV2;
}
