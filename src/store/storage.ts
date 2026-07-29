import type { PersistStorage, StorageValue } from "zustand/middleware";

type TimerHandle = ReturnType<typeof setTimeout>;

/**
 * Wraps localStorage with a debounced setItem to avoid
 * synchronous I/O stalls during rapid state changes.
 */
export function debouncedStorage<S>(): PersistStorage<S> {
  const timers = new Map<string, TimerHandle>();

  return {
    getItem: (name: string) => {
      const raw = localStorage.getItem(name);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as StorageValue<S>;
      } catch {
        return null;
      }
    },
    setItem: (name: string, value: StorageValue<S>) => {
      clearTimeout(timers.get(name));
      timers.set(
        name,
        setTimeout(() => {
          timers.delete(name);
          localStorage.setItem(name, JSON.stringify(value));
        }, 300),
      );
    },
    removeItem: (name: string) => {
      clearTimeout(timers.get(name));
      timers.delete(name);
      localStorage.removeItem(name);
    },
  };
}
