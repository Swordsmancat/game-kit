# Agent Instructions (`game-kit`)

## Rule entrypoints

This root file is the project-wide rule source for repository work. `templates/starter-game/AGENTS.md` adds starter-package commands and directory conventions only. A game generated below `games/` inherits this root file and does not get a second project-wide rule layer from the scaffold. A project that explicitly adopts a stricter design, delivery, or playtest protocol records that decision in its own project materials.

## Maintaining plans across sessions

- This repository requests Markdown for substantive optimization proposals, game and framework designs, research, technical choices and multi-stage plans, including those raised as questions. Save useful conclusions as they emerge, before replying. Skip quick answers, status queries and routine fixes. Respect explicit chat-only or read-only instructions. Documenting a proposal does not authorize implementation.
- When starting or resuming related work, read the root [active plan index](docs/INDEX.md) and matching material. Check for an existing plan even if unlisted. Reconcile it with the user's latest direction and workspace. Keep one current document per topic. For new topics use `docs/plans/<topic>.md` for the framework or `games/<game>/docs/plans/<topic>.md` for a single game. Preserve frozen study protocols and evidence.
- Revise the same document on each decision, correction, rejection or milestone. Keep the goal, constraints, current proposal, tradeoffs, rejected options and reasons, progress, evidence, open issues and next step clear. Update the index link, status and next step when they change. Retire completed or superseded entries from the active list. Summarize changes and link the document in chat. Report failed saves.

## Project scope and evidence

- Start with the user's goal, target devices, accepted decisions and rejected directions for this project. Keep proposals, simulations, observed play and human approval distinct. Re-open only decisions affected by new evidence. Never claim a playtest, permission or asset licence without a source.
- Use `.agents/skills/game-design/SKILL.md` before creating, critiquing or changing gameplay, balance, player experience, art direction or sourcing assets. Skip it for implementing finalized specs, routine bugs, refactors and established export pipelines. Follow [design and verification guidance](docs/DESIGN_WORKFLOW.md) for method selection and historical experiments. A study's protocol applies to that study only.
- In the [production handoff](.agents/skills/game-design/references/production.md#写给制作者的交接), preserve why the chosen mechanic won, the key player action, effective decisions, evidence, known limits and the next unresolved issue. Keep scope and player consent explicit for playtest data.
- [Verify playable builds](.agents/skills/game-design/references/playtesting-critique.md#可玩版本验收) from the normal entry. Retain legal winning inputs per challenge level. For open-ended play, compare different intentions and how play ends. After a fix, repeat the reported case and a counterexample.

## Architecture invariants

- Compose small, single-responsibility modules with pure rules and thin I/O adapters. Keep deterministic gameplay in `src/core/` under a DOM-free `tsconfig.core.json`. UI dispatches actions or fixed-step input. Rendering, VFX and playback consume state and events, never change simulation outcomes.
- `@game-kit/core` and plugins' `./pure` entries stay free of DOM, Electron and PixiJS runtime dependencies. The `@game-kit/desktop-host` root never statically imports Electron. Only `/main` and `/preload` touch it.
- Keep game-specific features local. Reusable optional capabilities use `npm run new:plugin -- <kebab-name>`, `host.use(plugin)`, typed `createServiceToken<T>()`, explicit `requires` and `ctx.onDispose(...)` for listeners, timers and GPU resources. Keep core and desktop host minimal. Standalone and web builds must never load Steam, `steamworks-ffi-node`, `koffi` or native Steam DLLs.
- Desktop writes use `createUserDataStore` with atomic replacement, strict keys and corrupt-KV quarantine. Cross-run profiles use `createProfileStore`, refuse corrupt slot overwrites and verify legacy migrations by read-back.
- Vite and Vitest use `scripts/workspaceAliases.mjs`. Generate TypeScript paths via `npm run sync:paths` after adding or renaming a package or subpath export. Never hand-duplicate paths.

## Verification and assets

- After package, plugin or template changes run `npm run typecheck`, `npm test`, `npm run build:starter`, `npm run build:starter:standalone` and `npm run test:e2e` (system Edge, `templates/starter-game/test-results/smoke.png`). After audit gate or `sim-tools` threshold changes also run `npm run calibrate:fun`. Every broken calibration variant must stay flagged by its criterion and no original may be flagged.
- Before comparing, critiquing or compositing over an in-game frame, use the current live build or a verified fresh E2E capture. Mockups under `docs/art/` and `docs/proposals/` cannot establish runtime appearance. Verify dynamic feedback in motion and track external assets' sources and licences. See [asset pipelines](tools/asset-pipelines/README.md).
- Keep one active art spec. Mark superseded specs on line 1 with a redirect. Isolate rejected mockups under `docs/art/_archive/` with a README marked `已废弃`, `superseded` or `historical only`. Sync reference shots after sprite, lighting or UI changes or replace them with a reproducible capture command.
