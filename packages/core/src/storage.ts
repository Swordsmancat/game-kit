export interface HostStorageBridge {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** In-memory storage implementation for tests, headless CLI tools, and sandboxed previews. */
export function createMemoryStorage(initial?: Readonly<Record<string, string>>): HostStorageBridge {
  const map = new Map<string, string>(initial ? Object.entries(initial) : undefined);
  return {
    getItem(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

/** Scopes a storage bridge under a key prefix so plugins and games never collide. */
export function createNamespacedStorage(base: HostStorageBridge, prefix: string): HostStorageBridge {
  const fullKey = (key: string): string => `${prefix}${key}`;
  return {
    getItem(key) {
      return base.getItem(fullKey(key));
    },
    setItem(key, value) {
      base.setItem(fullKey(key), value);
    },
    removeItem(key) {
      base.removeItem(fullKey(key));
    },
  };
}
