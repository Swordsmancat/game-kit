import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoverWorkspaceAliases } from '../scripts/workspaceAliases.mjs';
import { applyAction } from '../templates/starter-game/src/core/actions';
import { createInitialState } from '../templates/starter-game/src/core/state';

describe('workspace aliases & starter-game pure core', () => {
  it('auto-discovers all packages and places subpath exports before package roots', () => {
    const aliases = discoverWorkspaceAliases(resolve(import.meta.dirname, '..'));
    const keys = Object.keys(aliases);
    expect(keys).toContain('@game-kit/core');
    expect(keys).toContain('@game-kit/plugin-pixel-stage/pure');
    expect(keys).toContain('@game-kit/plugin-steam-ghost/renderer');
    expect(keys.indexOf('@game-kit/plugin-pixel-stage/pure')).toBeLessThan(keys.indexOf('@game-kit/plugin-pixel-stage'));
  });

  it('produces identical deterministic state transitions for the same seed', () => {
    let a = createInitialState(123);
    let b = createInitialState(123);
    for (let i = 0; i < 5; i++) {
      const outA = applyAction(a, { kind: 'roll' });
      const outB = applyAction(b, { kind: 'roll' });
      expect(outA).toEqual(outB);
      a = outA.state;
      b = outB.state;
    }
    expect(a.turn).toBe(6);
    expect(a.score).toBeGreaterThan(0);
    expect(applyAction(a, { kind: 'reset', seed: 99 }).state).toEqual(createInitialState(99));
  });
});
