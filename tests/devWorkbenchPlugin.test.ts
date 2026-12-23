import { describe, expect, it, vi } from 'vitest';
import { createOutpostDevAdapter } from '../games/p1-2d-outpost/src/dev/adapter';
import { createGameHost } from '@game-kit/core';
import {
  DEV_WORKBENCH_SERVICE,
  createDevWorkbench,
  createLiveBridge,
  createDevWorkbenchPlugin,
} from '@game-kit/plugin-dev-workbench';
import { buildWorkbenchHref, parseWorkbenchQuery } from '@game-kit/plugin-dev-workbench/pure';

describe('@game-kit/plugin-dev-workbench', () => {
  it('detects reset and regrowth to the same action count between two recording samples', async () => {
    vi.stubGlobal('window', new EventTarget());
    const live = createLiveBridge({ adapter: createOutpostDevAdapter(), present() {}, setPaused() {} });
    try {
      const port = window.__GAME_KIT_DEV__!;
      await port.dispatch({ command: 'resume' });
      const action = { kind: 'choose_opening', doctrine: 'merchant' } as const;
      live.dispatch(action);
      const before = port.replayProgress();
      live.reset();
      live.dispatch(action);
      const after = port.replayProgress();
      expect(after.steps).toBe(1);
      expect(after.generation).not.toBe(before.generation);
      expect((await port.dispatch({ command: 'replay.record' })).data).toMatchObject({ steps: [{ input: action }] });
    } finally { live.dispose(); vi.unstubAllGlobals(); }
  });
  it('parses query strings, matches registered surfaces, and stays completely disabled in production', () => {
    expect(parseWorkbenchQuery('?stage=lookdev&seed=7')).toMatchObject({ group: 'stage', id: 'lookdev' });
    expect(parseWorkbenchQuery('?sheet=audio')).toMatchObject({ group: 'sheet', id: 'audio' });
    expect(parseWorkbenchQuery('?other=1')).toBeNull();
    expect(buildWorkbenchHref('stage', 'sandbox', { units: 'px' })).toBe('?stage=sandbox&units=px');

    const devWb = createDevWorkbench({
      enabled: true,
      surfaces: [
        { group: 'sheet', id: 'audio', title: 'Audio Sheet', mount() {} },
        { group: 'stage', id: 'lookdev', title: 'Lookdev', mount() {} },
      ],
    });

    expect(devWb.match('?sheet=audio')?.surface).toMatchObject({ id: 'audio' });
    expect(devWb.match('?stage=lookdev')?.surface).toMatchObject({ id: 'lookdev' });
    expect(devWb.match('?workbench=index')?.surface).toBe('index');
    expect(devWb.match('?sheet=missing')).toBeNull();

    // Duplicate registration throws loudly
    expect(() => devWb.register({ group: 'sheet', id: 'audio', title: 'Dup', mount() {} })).toThrow(/Duplicate/);

    // Disabled (production) workbench matches NOTHING — not even index
    const prodWb = createDevWorkbench({
      enabled: false,
      surfaces: [{ group: 'sheet', id: 'audio', title: 'Audio Sheet', mount() {} }],
    });
    expect(prodWb.match('?sheet=audio')).toBeNull();
    expect(prodWb.match('?workbench=index')).toBeNull();
  });

  it('registers DEV_WORKBENCH_SERVICE on GameHost', async () => {
    const host = createGameHost({ appId: 'wb-test', hostBridge: null, storage: null }).use(
      createDevWorkbenchPlugin({
        enabled: true,
        surfaces: [{ group: 'sheet', id: 'atlas', title: 'Atlas', mount() {} }],
      }),
    );
    await host.start();
    const wb = host.require(DEV_WORKBENCH_SERVICE);
    expect(wb.list()).toHaveLength(1);
    expect(wb.match('?sheet=atlas')?.route.id).toBe('atlas');
    await host.dispose();
  });
});
