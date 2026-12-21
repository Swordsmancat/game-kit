# Starter game local rules

The [repository rules](../../AGENTS.md) apply throughout this package.

## Local verification

- `src/core/` contains deterministic game rules and stays free of DOM, Electron, and PixiJS runtime dependencies. Check it with `tsc --noEmit -p tsconfig.core.json`.
- `src/main.ts` and `src/ui/` are thin adapters that render state and dispatch actions into `src/core/`.
- `electron/main.ts` and `electron/preload.ts` wrap the desktop host. Keep Electron imports in those entrypoints.
- `e2e/smoke.spec.ts` uses the starter's Playwright setup and writes the visual smoke capture to `test-results/smoke.png`.
- Run the package checks from this directory.

```bash
tsc --noEmit -p tsconfig.core.json
tsc --noEmit -p tsconfig.json
tsc --noEmit -p tsconfig.electron.json
npm run build
npm run desktop:build
npm run desktop:build:standalone
npm run test:e2e
```
