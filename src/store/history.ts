import type { CanvasItem } from "../types/canvas";
import type { Layer } from "./layers";

interface Snapshot {
  layers: Layer[];
  /** Deep-cloned layer items keyed by layer id. */
  items: Map<string, CanvasItem[]>;
}

const MAX_HISTORY = 50;

let undoStack: Snapshot[] = [];
let redoStack: Snapshot[] = [];
let listeners: Array<() => void> = [];

function cloneItems(map: Map<string, CanvasItem[]>): Map<string, CanvasItem[]> {
  const out = new Map<string, CanvasItem[]>();
  for (const [id, items] of map) {
    out.set(id, items.map(cloneItem));
  }
  return out;
}

function cloneItem(item: CanvasItem): CanvasItem {
  const base = { ...item };
  if (item.type === "path") {
    const p = item as unknown as { segments: Float64Array };
    return { ...base, segments: p.segments.slice() } as unknown as CanvasItem;
  }
  if (item.type === "group") {
    const g = item as unknown as { children: CanvasItem[]; matrix?: Float64Array };
    return { ...base, children: g.children.map(cloneItem), matrix: g.matrix ? g.matrix.slice() : undefined } as unknown as CanvasItem;
  }
  // raster — image reference is shared (not cloned)
  return base;
}

export function subscribe(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter((l) => l !== fn); };
}

function notify() {
  for (const fn of listeners) fn();
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}

/**
 * Push current state onto the undo stack.
 * Call BEFORE a mutation. Clears redo stack.
 */
export function pushHistory(
  layers: Layer[],
  itemMap: Map<string, CanvasItem[]>,
) {
  undoStack.push({
    layers: structuredClone(layers),
    items: cloneItems(itemMap),
  });
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
  notify();
}

/**
 * Restore the previous state. Returns the snapshot to apply, or null.
 * The caller must update zustand + itemMap from the returned snapshot.
 */
export function undo(
  currentLayers: Layer[],
  currentItems: Map<string, CanvasItem[]>,
): Snapshot | null {
  if (undoStack.length === 0) return null;

  // Save current state to redo
  redoStack.push({
    layers: structuredClone(currentLayers),
    items: cloneItems(currentItems),
  });

  const snap = undoStack.pop()!;
  notify();
  return snap;
}

export function redo(
  currentLayers: Layer[],
  currentItems: Map<string, CanvasItem[]>,
): Snapshot | null {
  if (redoStack.length === 0) return null;

  // Save current state to undo
  undoStack.push({
    layers: structuredClone(currentLayers),
    items: cloneItems(currentItems),
  });

  const snap = redoStack.pop()!;
  notify();
  return snap;
}
