import type { RasterSource } from "../raster/source";
import type { PathData } from "../types";
import { lineAvgFlat } from "./kernel";

export interface SketchyParams {
  maxSegmentLength: number;
  minSegmentLength: number;
  nibSize: number;
  angleStep: number;
  maxIterations: number;
}

export function generateSketchy(
  source: RasterSource,
  params: SketchyParams,
): PathData[] {
  const { maxSegmentLength, minSegmentLength, nibSize, angleStep, maxIterations } = params;
  const w = source.width;
  const h = source.height;
  const halfNib = (nibSize - 1) / 2;

  // Snapshot entire source into working copy + compute total brightness
  const data = new Float64Array(w * h);
  let totalBrightness = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = source.sample(x, y);
      data[y * w + x] = v;
      totalBrightness += v;
    }
  }

  // Target: remove 70% of the remaining darkness.
  // 0 = black, 1 = white.  maxBrightness = w*h (all white).
  const maxBrightness = w * h;
  const totalDarkness = maxBrightness - totalBrightness;
  const targetBrightness = totalBrightness + totalDarkness * 0.7;
  let currentBrightness = totalBrightness;

  // Helper: clear a line kernel and return the brightness increase.
  function lineClearTracked(
    x1: number, y1: number, x2: number, y2: number, radius: number,
  ): void {
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    const steps = Math.max(dx, dy, 1);
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const cx = Math.round(x1 + (x2 - x1) * t);
      const cy = Math.round(y1 + (y2 - y1) * t);
      for (let dy2 = -radius; dy2 <= radius; dy2++) {
        const py = cy + dy2;
        if (py < 0 || py >= h) continue;
        for (let dx2 = -radius; dx2 <= radius; dx2++) {
          const px = cx + dx2;
          if (px < 0 || px >= w) continue;
          const idx = py * w + px;
          const old = data[idx];
          if (old < 1) {
            currentBrightness += 1 - old;
            data[idx] = 1;
          }
        }
      }
    }
  }

  // Find darkest pixel as starting point
  let x = 0;
  let y = 0;
  let darkest = 2;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = data[j * w + i];
      if (v < darkest) { darkest = v; x = i; y = j; }
    }
  }
  // Helper to find the darkest remaining pixel. Returns false if nothing
  // dark enough remains (sketching is done).
  function findDarkest(): boolean {
    darkest = 2;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const v = data[j * w + i];
        if (v < darkest) { darkest = v; x = i; y = j; }
      }
    }
    return darkest < 0.6;
  }

  // Precompute cos/sin tables
  const angleCount = Math.floor(360 / angleStep);
  const cosTable = new Float64Array(angleCount);
  const sinTable = new Float64Array(angleCount);
  for (let a = 0; a < angleCount; a++) {
    const rad = (a * angleStep * Math.PI) / 180;
    cosTable[a] = Math.cos(rad);
    sinTable[a] = Math.sin(rad);
  }

  const segments: number[] = [];
  const lengthRange = maxSegmentLength - minSegmentLength;
  for (let iter = 0; iter < maxIterations; iter++) {
    if (currentBrightness >= targetBrightness) break;

    const randomLength = minSegmentLength + Math.random() * lengthRange;

    // Collect valid angles with their darkness scores.
    const candidates: { a: number; nx: number; ny: number; avg: number }[] = [];
    for (let a = 0; a < angleCount; a++) {
      const nx = x + cosTable[a] * randomLength;
      const ny = y + sinTable[a] * randomLength;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const avg = lineAvgFlat(data, w, h, x, y, nx, ny, halfNib);
      candidates.push({ a, nx, ny, avg });
    }

    if (candidates.length === 0) {
      if (!findDarkest()) break;
      continue;
    }

    // Pick a candidate: 80% best, 20% random exploration.
    candidates.sort((c, d) => c.avg - d.avg);
    const pick = Math.random() < 0.2 && candidates.length > 1
      ? candidates[1 + Math.floor(Math.random() * (candidates.length - 1))]
      : candidates[0];

    lineClearTracked(x, y, pick.nx, pick.ny, halfNib);
    segments.push(x, y, pick.nx, pick.ny);
    x = pick.nx;
    y = pick.ny;
  }

  if (segments.length === 0) return [];

  return [{
    segments: new Float64Array(segments),
    closed: false,
  }];
}

export function defaultSketchyParams(): SketchyParams {
  return {
    maxSegmentLength: 100,
    minSegmentLength: 10,
    nibSize: 1,
    angleStep: 3,
    maxIterations: 40000,
  };
}
