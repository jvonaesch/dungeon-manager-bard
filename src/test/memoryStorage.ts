/** An in-memory `Storage` for tests. */
export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

/** Storage of a player with shuffle off (it is on by default), so a test gets the songs in the order it queues them. */
export function plainOrderStorage(): Storage {
  const store = memoryStorage();
  store.setItem('bard.settings', JSON.stringify({ shuffle: false }));
  return store;
}
