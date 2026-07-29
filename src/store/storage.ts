import type { PersistStorage, StorageValue } from "zustand/middleware";

type TimerHandle = number;

const pending = new Map<string, { value: string; timer: TimerHandle }>();

// Flush all pending writes on page unload so no changes are lost.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    for (const [name, entry] of pending) {
      clearTimeout(entry.timer);
      localStorage.setItem(name, entry.value);
    }
    pending.clear();
  });
}

/**
 * Wraps localStorage with a debounced setItem to avoid
 * synchronous I/O stalls during rapid state changes.
 * Pending writes are flushed on beforeunload.
 */
export function debouncedStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name: string) => {
      // Drain any pending write for this key first (stale timer about to fire).
      const p = pending.get(name);
      if (p) {
        clearTimeout(p.timer);
        localStorage.setItem(name, p.value);
        pending.delete(name);
      }
      const raw = localStorage.getItem(name);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as StorageValue<S>;
      } catch {
        return null;
      }
    },
    setItem: (name: string, value: StorageValue<S>) => {
      const prev = pending.get(name);
      if (prev) clearTimeout(prev.timer);
      const serialized = JSON.stringify(value);
      const timer = setTimeout(() => {
        pending.delete(name);
        localStorage.setItem(name, serialized);
      }, 300);
      pending.set(name, { value: serialized, timer });
    },
    removeItem: (name: string) => {
      const prev = pending.get(name);
      if (prev) {
        clearTimeout(prev.timer);
        pending.delete(name);
      }
      localStorage.removeItem(name);
    },
  };
}
