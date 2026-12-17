# P1/P2 2D Outpost Slice (`@game-kit/p1-2d-outpost`)

## Design Goals
- End-to-end 2D strategy/management vertical slice + realtime 120-sprite stress scene sharing `@game-kit/plugin-runtime/pure`.
- Pure deterministic rules in `src/core/` (zero DOM/Node I/O) with one-way UI binding in `src/main.ts`.

## Unified Terminology
- **Doctrine**: Opening archetype (`merchant` | `engineer` | `alchemist`).
- **OutpostItemDef**: Collectible/shop item in `src/core/contentCatalog.ts` (must declare `id`, `nameKey`, `icon`, `sfx`, `unlockMetaRuns`, `requires`).
- **Batch 1 Stable IDs**: Published IDs in `BATCH1_STABLE_IDS` that must never be removed or renamed.
- **v1 -> v2 Save Migration**: `src/core/saveMigration.ts` (`migrateOutpostSaveV1ToV2`) upgrades legacy saves without overwriting corrupt/future slots.

## Active Art & Audio Direction
- Sprites: `sprites/outpost-relics.png`, `sprites/outpost-hull.png` (indexed 16px grid, clean alpha edges).
- Audio: `audio/pickup-chime.aud`, `audio/trade-coin.aud` (mono, -16 dB RMS).
- Asset provenance manifest: `OUTPOST_ASSET_MANIFEST` in `src/core/contentCatalog.ts`.

## Key Entry Points
- Rules & state: `src/core/outpostState.ts`
- Content tables, locales & asset manifest: `src/core/contentCatalog.ts`
- Save migration: `src/core/saveMigration.ts`
- Realtime stress sim: `src/core/realtimeStress.ts`
- UI & dev-workbench repro surface: `src/main.ts`
- Unit tests: `tests/p1Slice2d.test.ts`, `tests/p2Slice2d.test.ts`
- E2E & perf soak: `e2e/outpost.spec.ts`, `e2e/perf-soak.spec.ts`

## Content Authoring Conventions (Hardened via Cross-Session AI Handoff)
- **Append-only `OUTPOST_ITEMS` ordering**: Batch 1 items occupy indices `0..3`; append new hand-authored items after `BATCH2_ITEMS` so batch-sim reachability and stable-ID slices stay intact.
- **Localization**: `BATCH2_ITEMS` auto-generate locale keys; hand-authored items must add matching `en-US` and `zh-CN` entries in `buildOutpostLocales()` using kebab-case IDs (`solar-astrolabe`) and `item.<snake_case>` keys (`item.solar_astrolabe`).
- **Automatic save-migration registration**: `src/core/saveMigration.ts` derives `VALID_ITEM_IDS` from `OUTPOST_ITEMS` at module load; adding an item to `OUTPOST_ITEMS` automatically enables v1→v2 and v2 save support.
- **Deterministic RNG**: `@game-kit/core`'s `Rng` is integer-only (`nextU32()`, `int()`, `range()`, `chance()`, `pick()` — no `next()`).

## Acceptance Criteria & Handoff Record
- Current version: `gameVersion: 0.2.0`, `contentVersion: outpost-c2`, `formatVersion: 2`.
- Verification: `npm run check`, `npm test`, `npm --workspace @game-kit/p1-2d-outpost run test:e2e`.
- Unverified scope: Desktop Steam/cloud sync (covered in starter-game, not outpost).
