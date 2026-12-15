import { describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import {
  DEV_WORKBENCH_SERVICE,
  createDevWorkbench,
  createDevWorkbenchPlugin,
} from '@game-kit/plugin-dev-workbench';
import { buildWorkbenchHref, parseWorkbenchQuery } from '@game-kit/plugin-dev-workbench/pure';

describe('@game-kit/plugin-dev-workbench', () => {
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
