import { activeStorage, DEFAULT_HOST_GLOBAL_KEY, getHostBridge, type GameHostBridge } from './hostBridge';
import type { HostStorageBridge } from './storage';

declare const SERVICE_TOKEN_BRAND: unique symbol;

/** Strongly-typed lookup token for services provided by plugins on a `GameHost`. */
export interface ServiceToken<T> {
  readonly id: symbol;
  readonly description: string;
  readonly [SERVICE_TOKEN_BRAND]?: T;
}

export function createServiceToken<T>(description: string): ServiceToken<T> {
  return { id: Symbol(description), description };
}

export type DisposeFn = () => void | Promise<void>;

export interface GamePluginContext {
  readonly appId: string;
  readonly hostBridge: GameHostBridge | null;
  readonly storage: HostStorageBridge | null;
  /** Publishes a typed service so the game or downstream plugins can consume it. */
  provide<T>(token: ServiceToken<T>, service: T): void;
  get<T>(token: ServiceToken<T>): T | undefined;
  require<T>(token: ServiceToken<T>): T;
  /** Registers a cleanup hook executed in reverse registration order on `host.dispose()`. */
  onDispose(fn: DisposeFn): void;
}

export interface GamePlugin {
  readonly id: string;
  /** Optional tokens that must already be provided by an earlier plugin before `setup()` runs. */
  readonly requires?: readonly ServiceToken<unknown>[];
  setup(ctx: GamePluginContext): void | Promise<void>;
}

export interface GameHostOptions {
  readonly appId: string;
  /** Override host bridge detection (useful in tests or custom embedded shells). */
  readonly hostBridge?: GameHostBridge | null;
  /** Override storage detection (defaults to `hostBridge.storage` or `localStorage`). */
  readonly storage?: HostStorageBridge | null;
  /** Custom global variable key used to detect the preload bridge. */
  readonly hostGlobalKey?: string;
}

export interface GameHost {
  readonly appId: string;
  readonly hostBridge: GameHostBridge | null;
  readonly storage: HostStorageBridge | null;
  readonly started: boolean;
  readonly disposed: boolean;
  use(plugin: GamePlugin): GameHost;
  hasPlugin(id: string): boolean;
  listPlugins(): readonly string[];
  start(): Promise<void>;
  get<T>(token: ServiceToken<T>): T | undefined;
  require<T>(token: ServiceToken<T>): T;
  dispose(): Promise<void>;
}

/**
 * Minimal plugin container for games.
 *
 * Games register only the plugins they need (e.g. Steam, HD-Pixel Stage, Audio, Async Ghost)
 * via `.use(plugin)` and resolve their typed services via `host.get(TOKEN)` / `host.require(TOKEN)`.
 */
export function createGameHost(options: GameHostOptions): GameHost {
  const globalKey = options.hostGlobalKey ?? DEFAULT_HOST_GLOBAL_KEY;
  const hostBridge = options.hostBridge !== undefined ? options.hostBridge : getHostBridge(globalKey);
  const storage = options.storage !== undefined ? options.storage : (hostBridge?.storage ?? activeStorage(globalKey));

  const plugins: GamePlugin[] = [];
  const pluginIds = new Set<string>();
  const services = new Map<symbol, unknown>();
  const disposers: DisposeFn[] = [];

  let started = false;
  let starting: Promise<void> | null = null;
  let disposed = false;

  const get = <T>(token: ServiceToken<T>): T | undefined => {
    return services.get(token.id) as T | undefined;
  };

  const requireService = <T>(token: ServiceToken<T>): T => {
    if (!services.has(token.id)) {
      throw new Error(`Missing required service "${token.description}". Register the plugin providing it before use.`);
    }
    return services.get(token.id) as T;
  };

  const runDisposers = async (): Promise<void> => {
    const errors: unknown[] = [];
    while (disposers.length > 0) {
      const fn = disposers.pop()!;
      try {
        await fn();
      } catch (error) {
        errors.push(error);
      }
    }
    services.clear();
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, 'Multiple plugin disposers failed');
  };

  const ctx: GamePluginContext = {
    appId: options.appId,
    hostBridge,
    storage,
    provide(token, service) {
      if (services.has(token.id)) {
        throw new Error(`Service "${token.description}" is already provided on host "${options.appId}".`);
      }
      services.set(token.id, service);
    },
    get,
    require: requireService,
    onDispose(fn) {
      disposers.push(fn);
    },
  };

  const host: GameHost = {
    appId: options.appId,
    hostBridge,
    storage,
    get started() {
      return started;
    },
    get disposed() {
      return disposed;
    },

    use(plugin) {
      if (started || starting) {
        throw new Error(`Cannot register plugin "${plugin.id}" after host.start() has been called.`);
      }
      if (disposed) {
        throw new Error(`Cannot register plugin "${plugin.id}" on a disposed host.`);
      }
      if (!plugin.id.trim()) {
        throw new Error('Plugin id must be a non-empty string.');
      }
      if (pluginIds.has(plugin.id)) {
        throw new Error(`Duplicate plugin id "${plugin.id}" on host "${options.appId}".`);
      }
      pluginIds.add(plugin.id);
      plugins.push(plugin);
      return host;
    },

    hasPlugin(id) {
      return pluginIds.has(id);
    },

    listPlugins() {
      return plugins.map((plugin) => plugin.id);
    },

    async start() {
      if (disposed) throw new Error(`Host "${options.appId}" has already been disposed.`);
      if (started) return;
      if (starting) return starting;

      starting = (async () => {
        try {
          for (const plugin of plugins) {
            for (const dep of plugin.requires ?? []) {
              if (!services.has(dep.id)) {
                throw new Error(
                  `Plugin "${plugin.id}" requires service "${dep.description}", which has not been provided by an earlier plugin.`,
                );
              }
            }
            await plugin.setup(ctx);
          }
          started = true;
        } catch (error) {
          await runDisposers().catch(() => {});
          throw error;
        } finally {
          starting = null;
        }
      })();

      return starting;
    },

    get,
    require: requireService,

    async dispose() {
      if (disposed) return;
      disposed = true;
      started = false;
      await runDisposers();
    },
  };

  return host;
}
