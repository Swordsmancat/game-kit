import { describe, expect, it, vi } from 'vitest';
import {
  createGameHost,
  createMemoryStorage,
  createServiceToken,
  type GameHostBridge,
  type GamePlugin,
} from '@game-kit/core';

describe('@game-kit/core plugin host', () => {
  it('registers plugins, resolves typed services in order, and disposes in reverse LIFO order', async () => {
    const events: string[] = [];
    const STORAGE_SVC = createServiceToken<{ tag: string }>('storage-svc');
    const STAGE_SVC = createServiceToken<{ parentTag: string }>('stage-svc');

    const first: GamePlugin = {
      id: 'first',
      setup(ctx) {
        events.push('setup:first');
        ctx.provide(STORAGE_SVC, { tag: `ok:${ctx.appId}` });
        ctx.onDispose(() => {
          events.push('dispose:first');
        });
      },
    };

    const second: GamePlugin = {
      id: 'second',
      requires: [STORAGE_SVC],
      async setup(ctx) {
        events.push('setup:second');
        const dep = ctx.require(STORAGE_SVC);
        ctx.provide(STAGE_SVC, { parentTag: dep.tag });
        ctx.onDispose(async () => {
          events.push('dispose:second');
        });
      },
    };

    const host = createGameHost({
      appId: 'test-game',
      hostBridge: null,
      storage: createMemoryStorage(),
    })
      .use(first)
      .use(second);

    expect(host.hasPlugin('first')).toBe(true);
    expect(host.listPlugins()).toEqual(['first', 'second']);
    expect(host.started).toBe(false);

    await host.start();
    // Second start is an idempotent no-op.
    await host.start();

    expect(host.started).toBe(true);
    expect(host.require(STAGE_SVC)).toEqual({ parentTag: 'ok:test-game' });
    expect(events).toEqual(['setup:first', 'setup:second']);

    await host.dispose();
    await host.dispose();
    expect(host.disposed).toBe(true);
    expect(host.get(STAGE_SVC)).toBeUndefined();
    expect(events).toEqual(['setup:first', 'setup:second', 'dispose:second', 'dispose:first']);
  });

  it('rejects missing required services and rolls back already-initialized plugins on startup error', async () => {
    const TOKEN_A = createServiceToken<number>('token-a');
    const TOKEN_B = createServiceToken<number>('token-b');
    const disposeA = vi.fn();

    const host = createGameHost({ appId: 'rollback-test', hostBridge: null, storage: null })
      .use({
        id: 'plugin-a',
        setup(ctx) {
          ctx.provide(TOKEN_A, 1);
          ctx.onDispose(disposeA);
        },
      })
      .use({
        id: 'plugin-b',
        requires: [TOKEN_B],
        setup() {},
      });

    await expect(host.start()).rejects.toThrow(/requires service "token-b"/);
    expect(disposeA).toHaveBeenCalledTimes(1);
    expect(host.started).toBe(false);
    expect(host.get(TOKEN_A)).toBeUndefined();
  });

  it('guards against duplicate plugin ids, duplicate services, and late registration', async () => {
    const TOKEN = createServiceToken<string>('dup-token');
    const host = createGameHost({ appId: 'guard-test', hostBridge: null, storage: null });

    host.use({
      id: 'p1',
      setup(ctx) {
        ctx.provide(TOKEN, 'a');
      },
    });
    expect(() => host.use({ id: 'p1', setup() {} })).toThrow(/Duplicate plugin id/);

    await host.start();
    expect(() => host.use({ id: 'p2', setup() {} })).toThrow(/after host\.start/);

    const dupServiceHost = createGameHost({ appId: 'dup-svc', hostBridge: null, storage: null })
      .use({ id: 'a', setup: (ctx) => ctx.provide(TOKEN, 'x') })
      .use({ id: 'b', setup: (ctx) => ctx.provide(TOKEN, 'y') });
    await expect(dupServiceHost.start()).rejects.toThrow(/already provided/);
  });

  it('inherits storage from an injected GameHostBridge when storage is not explicitly overridden', () => {
    const bridgeStorage = createMemoryStorage({ k: 'v' });
    const bridge: GameHostBridge = {
      channel: 'steam',
      storage: bridgeStorage,
      plugins: {},
    };
    const host = createGameHost({ appId: 'bridge-test', hostBridge: bridge });
    expect(host.storage).toBe(bridgeStorage);
    expect(host.storage?.getItem('k')).toBe('v');
  });
});
