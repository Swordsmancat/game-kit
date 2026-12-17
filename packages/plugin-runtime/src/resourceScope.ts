/**
 * Pure, zero-DOM reference-counted resource registry with scope-based ownership.
 * - Shared resources remain loaded until the LAST owning scope releases them.
 * - Late-arriving async loads for an already-released scope are disposed immediately on arrival.
 * - Failed loads leave no poisoned cache entry so callers can cleanly retry or exit.
 */

export interface ResourceDescriptor<TResource> {
  readonly key: string;
  load(): Promise<TResource> | TResource;
  dispose(resource: TResource): void | Promise<void>;
}

export interface ResourceScope {
  readonly id: string;
  readonly disposed: boolean;
  acquire<TResource>(descriptor: ResourceDescriptor<TResource>): Promise<TResource>;
  releaseAll(): Promise<void>;
}

export interface ResourceRegistryStats {
  readonly liveKeys: readonly string[];
  readonly refCounts: Readonly<Record<string, number>>;
  readonly disposeCount: number;
  readonly lateDisposeCount: number;
}

export interface ResourceRegistry {
  createScope(id: string): ResourceScope;
  getRefCount(key: string): number;
  hasLoaded(key: string): boolean;
  stats(): ResourceRegistryStats;
  disposeAll(): Promise<void>;
}

interface LiveEntry {
  readonly key: string;
  refCount: number;
  resource: unknown;
  ready: boolean;
  inflight: Promise<unknown> | null;
  dispose: (resource: unknown) => void | Promise<void>;
}

export function createResourceRegistry(): ResourceRegistry {
  const entries = new Map<string, LiveEntry>();
  const scopes = new Set<ResourceScope>();
  let disposeCount = 0;
  let lateDisposeCount = 0;

  const releaseKey = async (key: string): Promise<void> => {
    const entry = entries.get(key);
    if (!entry) return;
    entry.refCount -= 1;
    if (entry.refCount > 0) return;
    entries.delete(key);
    if (entry.ready) {
      disposeCount += 1;
      await entry.dispose(entry.resource);
    }
  };

  return {
    createScope(id) {
      let disposed = false;
      const ownedKeys = new Set<string>();

      const scope: ResourceScope = {
        id,
        get disposed() {
          return disposed;
        },

        async acquire<TResource>(descriptor: ResourceDescriptor<TResource>): Promise<TResource> {
          if (disposed) {
            throw new Error(`Cannot acquire resource "${descriptor.key}" on disposed scope "${id}".`);
          }
          const key = descriptor.key;
          let entry = entries.get(key);

          if (!entry) {
            const created: LiveEntry = {
              key,
              refCount: 0,
              resource: undefined,
              ready: false,
              inflight: null,
              dispose: (res) => descriptor.dispose(res as TResource),
            };
            entries.set(key, created);
            entry = created;

            created.inflight = Promise.resolve()
              .then(() => descriptor.load())
              .then(async (loaded) => {
                // If all owners exited while this load was in-flight, dispose immediately.
                if (entries.get(key) !== created || created.refCount <= 0) {
                  disposeCount += 1;
                  lateDisposeCount += 1;
                  await descriptor.dispose(loaded);
                  throw new Error(`Resource "${key}" arrived after all scopes exited.`);
                }
                created.resource = loaded;
                created.ready = true;
                created.inflight = null;
                return loaded;
              })
              .catch((err) => {
                if (entries.get(key) === created && !created.ready) {
                  entries.delete(key);
                }
                created.inflight = null;
                throw err;
              });
          }

          const firstForScope = !ownedKeys.has(key);
          if (firstForScope) {
            ownedKeys.add(key);
            entry.refCount += 1;
          }

          try {
            const loaded = entry.ready ? (entry.resource as TResource) : ((await entry.inflight!) as TResource);
            if (disposed) {
              if (ownedKeys.delete(key)) {
                await releaseKey(key);
              }
              throw new Error(`Scope "${id}" exited while loading resource "${key}".`);
            }
            return loaded;
          } catch (err) {
            if (firstForScope && ownedKeys.delete(key)) {
              if (entries.get(key) === entry) {
                entry.refCount = Math.max(0, entry.refCount - 1);
                if (entry.refCount === 0 && !entry.ready) {
                  entries.delete(key);
                }
              }
            }
            throw err;
          }
        },

        async releaseAll() {
          if (disposed) return;
          disposed = true;
          scopes.delete(scope);
          const keys = [...ownedKeys].reverse();
          ownedKeys.clear();
          const errors: unknown[] = [];
          for (const key of keys) {
            try {
              await releaseKey(key);
            } catch (err) {
              errors.push(err);
            }
          }
          if (errors.length === 1) throw errors[0];
          if (errors.length > 1) {
            throw new AggregateError(errors, `${errors.length} resource dispose(s) failed in scope "${id}"`);
          }
        },
      };

      scopes.add(scope);
      return scope;
    },

    getRefCount(key) {
      return entries.get(key)?.refCount ?? 0;
    },

    hasLoaded(key) {
      return Boolean(entries.get(key)?.ready);
    },

    stats() {
      const refCounts: Record<string, number> = {};
      const liveKeys: string[] = [];
      for (const [k, v] of entries) {
        if (v.ready) liveKeys.push(k);
        refCounts[k] = v.refCount;
      }
      return { liveKeys, refCounts, disposeCount, lateDisposeCount };
    },

    async disposeAll() {
      const errors: unknown[] = [];
      for (const scope of [...scopes].reverse()) {
        try {
          await scope.releaseAll();
        } catch (err) {
          errors.push(err);
        }
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) {
        throw new AggregateError(errors, `${errors.length} resource scope dispose(s) failed`);
      }
    },
  };
}
