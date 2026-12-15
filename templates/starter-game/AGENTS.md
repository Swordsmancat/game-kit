# Project Notes for Agents (New Game Starter)

## Verification

- `tsc --noEmit -p tsconfig.core.json && tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.electron.json`
- `npm run build`
- `npm run desktop:build` and `npm run desktop:build:standalone`
- `npm run test:e2e` (captures visual check screenshot to `test-results/smoke.png`)

## Structure & Boundaries

- `src/core/`: Pure deterministic game rules (`state.ts`, `actions.ts`). Checked by `tsconfig.core.json` with **no DOM/Electron/PixiJS types**. Use `Rng` / `mixSeed` from `@game-kit/core` instead of `Math.random()`.
- `src/main.ts` / `src/ui/`: Mounts `createGameHost()` with only the `@game-kit/plugin-*` modules this game needs. Reads state one-way and dispatches actions into `src/core/`.
- `electron/main.ts` & `electron/preload.ts`: Thin wrappers over `@game-kit/desktop-host` and optional native plugins (e.g. `@game-kit/plugin-steam`).
- `e2e/smoke.spec.ts`: Uses `seedInitialSettings` and `waitVisualsReady` from `@game-kit/cli-guards` to verify UI behavior and visual rendering without broken images.

## Design Before Implementation

When inventing gameplay, tuning curves, designing UI, or establishing art/audio direction for this game, read `../../.agents/skills/game-design/SKILL.md` (or copy `.agents/skills/game-design/` into this repo if detached) and lock the design before coding.
