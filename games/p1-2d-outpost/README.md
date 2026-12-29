# P1/P2 2D Outpost Slice (`@game-kit/p1-2d-outpost`)

## Design Goals
- End-to-end 2D strategy/management vertical slice + realtime 120-sprite stress scene sharing `@game-kit/plugin-runtime/pure`.
- Pure deterministic rules in `src/core/` (zero DOM/Node I/O) with one-way UI binding in `src/main.ts`.

## Unified Terminology
- **Doctrine**: Opening archetype (`merchant` | `engineer` | `alchemist`).
- **OutpostItemDef** represents a collectible in the runtime catalog. Author guaranteed shop offers in `src/core/shop.json`.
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
- **Shop pricing** comes from `src/core/shop.json`. A new game reads the current catalog. A saved game keeps its offered prices, prerequisites and sale flags until restart. Tuning overrides apply to a session only.
- **Adding an offer** requires a new kebab-case `id`, `nameEn`, `nameZh`, `cost`, `scoreBonus`, `unlockMetaRuns`, `requires`, `icon` and `sfx`. Reuse selected sprite and sound paths listed above. The name key derives from the ID. New offers appear alongside the original rotation once the profile has completed `unlockMetaRuns` runs. Set `requires` to one guaranteed shop ID or the empty string. A required item must already be in the bag to buy the offer.
- **Browser presentation** uses two original inline SVG glyphs and two synthesized sound effects keyed by the catalog paths. The manifest names identify the selected presentation. The browser does not download or play third-party files.
- **Published progression** keeps the original four guaranteed IDs, their prerequisites and unlock counts, random draws and quest rewards. Compass must cost at most the flask price and be affordable to an opening merchant. A prerequisite chain cannot cost more than the maximum gold available before settlement.
- **Automatic save-migration registration**: `src/core/saveMigration.ts` derives `VALID_ITEM_IDS` from `OUTPOST_ITEMS` at module load; adding an item to `OUTPOST_ITEMS` automatically enables v1→v2 and v2 save support.
- **Deterministic RNG**: `@game-kit/core`'s `Rng` is integer-only (`nextU32()`, `int()`, `range()`, `chance()`, `pick()` — no `next()`).

From the framework root, preview a price change or a new unlock in a project copy. Replace `DIR` with its directory.

```sh
node scripts/game-kit.mjs content --project DIR --game p1-2d-outpost --group items --id relic-compass
node scripts/game-kit.mjs content --project DIR --game p1-2d-outpost --intent '把远征罗盘的价格改为12'
node scripts/game-kit.mjs content --project DIR --game p1-2d-outpost --edit '{"operation":"create","target":"items","rows":[{"id":"lunar-dial","nameEn":"Lunar Dial","nameZh":"月影盘","cost":19,"scoreBonus":65,"unlockMetaRuns":1,"requires":"relic-compass","icon":"sprites/outpost-hull.png","sfx":"audio/trade-coin.aud"}]}'
```

Review `data.changes` and `data.issues`. To commit a valid preview, repeat that operation with `--approve` and its JSON `data.approval`. To undo, use `content` with the same game and project and pass the returned `data.undo` JSON to `--undo`.

For the price example, open a clean profile, choose Merchant and buy the compass. A price of 12 leaves 28 gold and one compass. Save and reload, then check that a second purchase stays disabled. For the unlock example, settle a run and restart. Check both languages, buy the compass, then buy the newly enabled dial.

## Acceptance Criteria & Handoff Record
- Current version: `gameVersion: 0.2.0`, `contentVersion: outpost-c2`, `formatVersion: 2`.
- Verification: `npm run check`, `npm test`, `npm --workspace @game-kit/p1-2d-outpost run test:e2e`.
- Unverified scope: Desktop Steam/cloud sync (covered in starter-game, not outpost).
