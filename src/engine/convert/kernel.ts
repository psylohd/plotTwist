import type { RasterSource } from "../raster/source";

// ---------------------------------------------------------------------------
// Shared kernel utilities for bitmap→vector converters.
// Used by sketchy (line-darkness sweep), crossed + spiral (point sampling).
// ---------------------------------------------------------------------------

/**
 * Average grayscale (0..1) in a square kernel around (cx, cy).
 * `source` is a read-only RasterSource; `radius` builds a (2r+1)² kernel.
 */
export function kernelAvg(
  source: RasterSource,
  cx: number,
  cy: number,
  radius: number,
): number {
  if (radius < 1) return source.sample(cx, cy);
  const { width, height } = source;
  let sum = 0;
  let count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      if (x < 0 || x >= width) continue;
      sum += source.sample(x, y);
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Average grayscale from a mutable Float64Array (working copy).
 * Same logic as kernelAvg but operates on a flat array indexed `y * w + x`.
 */
export function kernelAvgFlat(
  data: Float64Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
): number {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  if (radius < 1) {
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return 1;
    return data[iy * w + ix];
  }
  let sum = 0;
  let count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = iy + dy;
    if (y < 0 || y >= h) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = ix + dx;
      if (x < 0 || x >= w) continue;
      sum += data[y * w + x];
      count++;
    }
  }
  return count > 0 ? sum / count : 1;
}

/**
 * Clear a kernel region to 1.0 (white) in a mutable Float64Array.
 */
export function kernelClear(
  data: Float64Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  for (let dy = -radius; dy <= radius; dy++) {
    const y = iy + dy;
    if (y < 0 || y >= h) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = ix + dx;
      if (x < 0 || x >= w) continue;
      data[y * w + x] = 1;
    }
  }
}

/**
 * Average grayscale along a line from (x1,y1) to (x2,y2) with kernel radius.
 * Uses Bresenham-style stepping: steps along the major axis, sampling
 * the kernel at each step. Returns a number 0..1 (0 = black, 1 = white).
 */
export function lineAvg(
  source: RasterSource,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
): number {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const steps = Math.max(Math.round(dx > dy ? dx : dy), 1);

  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    sum += kernelAvg(source, x, y, radius);
  }
  return sum / (steps + 1);
}

/**
 * Clear a line in a mutable Float64Array by setting kernel regions to 1.0.
 * Steps along the major axis, clearing the kernel at each step.
 */
export function lineClear(
  data: Float64Array,
  w: number,
  h: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
): void {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const steps = Math.max(Math.round(dx > dy ? dx : dy), 1);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    kernelClear(data, w, h, x, y, radius);
  }
}

/**
 * Average grayscale along a line in a mutable Float64Array.
 * Same stepping as lineAvg but reads from flat array.
 */
export function lineAvgFlat(
  data: Float64Array,
  w: number,
  h: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
): number {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const steps = Math.max(Math.round(dx > dy ? dx : dy), 1);

  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    sum += kernelAvgFlat(data, w, h, x, y, radius);
  }
  return sum / (steps + 1);
}
