import type { PathData } from "../types";

// ---------------------------------------------------------------------------
// Marching squares — pure isoline extraction, no rendering library.
// ---------------------------------------------------------------------------

// Lookup: 4-bit corner index → array of [edgeA, edgeB] pairs.
const EDGE_TABLE: readonly [number, number][][] = [
  [],           [[0,3]],       [[0,1]],       [[1,3]],
  [[1,2]],      [[0,1],[2,3]], [[0,2]],       [[2,3]],
  [[2,3]],      [[0,2]],       [[1,2],[0,3]], [[1,2]],
  [[1,3]],      [[0,1]],       [[0,3]],       [],
];

// Per edge: [cornerStart, cornerEnd] for value interpolation.
const EDGE_CORNERS: readonly [number, number][] = [
  [0,1], [1,2], [2,3], [3,0],
];

export interface MarchingSquaresOptions {
  field: (x: number, y: number) => number;
  width: number;
  height: number;
  level: number;
  step: number;
}

interface Pt { x: number; y: number }
interface Segment { a: Pt; b: Pt }

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function marchingSquares(opts: MarchingSquaresOptions): PathData[] {
  const { field, width, height, level, step } = opts;
  const cols = Math.floor(width / step);
  const rows = Math.floor(height / step);
  if (cols < 1 || rows < 1) return [];

  const grid = new Float64Array((cols + 1) * (rows + 1));
  for (let iy = 0; iy <= rows; iy++) {
    const y = iy * step;
    const rowOff = iy * (cols + 1);
    for (let ix = 0; ix <= cols; ix++) {
      grid[rowOff + ix] = field(ix * step, y);
    }
  }

  return marchingSquaresFromGrid(grid, cols, rows, step, level);
}

export function marchingSquaresFromGrid(
  grid: Float64Array,
  cols: number,
  rows: number,
  step: number,
  level: number,
): PathData[] {
  const segments: Segment[] = [];

  for (let iy = 0; iy < rows; iy++) {
    const rowOff0 = iy * (cols + 1);
    const rowOff1 = (iy + 1) * (cols + 1);
    const y0 = iy * step;
    const y1 = y0 + step;
    for (let ix = 0; ix < cols; ix++) {
      const x0 = ix * step;
      const x1 = x0 + step;

      const v00 = grid[rowOff0 + ix];
      const v10 = grid[rowOff0 + ix + 1];
      const v11 = grid[rowOff1 + ix + 1];
      const v01 = grid[rowOff1 + ix];
      const corners = [v00, v10, v11, v01];

      let idx = 0;
      if (v00 >= level) idx |= 1;
      if (v10 >= level) idx |= 2;
      if (v11 >= level) idx |= 4;
      if (v01 >= level) idx |= 8;

      const edges = EDGE_TABLE[idx];
      if (edges.length === 0) continue;

      const cellX = [x0, x1, x1, x0];
      const cellY = [y0, y0, y1, y1];

      for (const [ea, eb] of edges) {
        segments.push({
          a: interpolateEdge(ea, corners, cellX, cellY, level),
          b: interpolateEdge(eb, corners, cellX, cellY, level),
        });
      }
    }
  }

  if (segments.length === 0) return [];
  return mergeSegments(segments);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function interpolateEdge(
  edge: number,
  corners: number[],
  cellX: number[],
  cellY: number[],
  level: number,
): Pt {
  const [c0, c1] = EDGE_CORNERS[edge];
  const v0 = corners[c0];
  const v1 = corners[c1];
  const denom = v1 - v0;
  const t = denom === 0 ? 0.5 : (level - v0) / denom;
  const tc = Math.max(0, Math.min(1, t));
  return {
    x: cellX[c0] + (cellX[c1] - cellX[c0]) * tc,
    y: cellY[c0] + (cellY[c1] - cellY[c0]) * tc,
  };
}

const SNAP = 1e4;
function snapKey(p: Pt): string {
  return `${Math.round(p.x * SNAP)},${Math.round(p.y * SNAP)}`;
}

interface NeighborResult { point: Pt }

function findNext(
  current: Pt,
  currentSegIdx: number,
  segments: Segment[],
  adj: Map<string, Array<[number, 0 | 1]>>,
  visited: boolean[],
): NeighborResult | null {
  const key = snapKey(current);
  const neighbors = adj.get(key);
  if (!neighbors) return null;
  for (const [segIdx, end] of neighbors) {
    if (segIdx === currentSegIdx || visited[segIdx]) continue;
    visited[segIdx] = true;
    const seg = segments[segIdx];
    return { point: end === 0 ? seg.b : seg.a };
  }
  return null;
}

function mergeSegments(segments: Segment[]): PathData[] {
  const adj = new Map<string, Array<[number, 0 | 1]>>();
  const add = (key: string, segIdx: number, end: 0 | 1) => {
    let arr = adj.get(key);
    if (!arr) { arr = []; adj.set(key, arr); }
    arr.push([segIdx, end]);
  };
  for (let i = 0; i < segments.length; i++) {
    add(snapKey(segments[i].a), i, 0);
    add(snapKey(segments[i].b), i, 1);
  }

  const visited = new Array(segments.length).fill(false);
  const paths: PathData[] = [];

  for (let i = 0; i < segments.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;

    const fwd: Pt[] = [];
    let front = segments[i].b;
    while (true) {
      const next = findNext(front, i, segments, adj, visited);
      if (!next) break;
      fwd.push(next.point);
      front = next.point;
    }

    const bwd: Pt[] = [];
    let back = segments[i].a;
    while (true) {
      const next = findNext(back, i, segments, adj, visited);
      if (!next) break;
      bwd.push(next.point);
      back = next.point;
    }

    // Build flat array: [reversed(bwd), a, b, fwd]
    const total = bwd.length + 2 + fwd.length;
    const out = new Float64Array(total * 2);
    let j = 0;
    for (let k = bwd.length - 1; k >= 0; k--) {
      out[j++] = bwd[k].x; out[j++] = bwd[k].y;
    }
    out[j++] = segments[i].a.x; out[j++] = segments[i].a.y;
    out[j++] = segments[i].b.x; out[j++] = segments[i].b.y;
    for (const p of fwd) {
      out[j++] = p.x; out[j++] = p.y;
    }

    // Closed check
    const closed = total > 2 &&
      Math.hypot(out[0] - out[(total-1)*2], out[1] - out[(total-1)*2+1]) < 1 / SNAP;

    paths.push({ segments: out, closed });
  }

  return paths;
}
