import { NoiseFieldSource } from "../raster/noise";
import { marchingSquaresFromGrid } from "../convert/contours";
import { PX_PER_MM } from "../constants";
import { simplifyPaths } from "../post/simplify";
import type { PathData } from "../types";

export interface TopographyParams {
  noiseScale: number;
  octaves: number;
  seed?: number;
  levels: number;
  sampleStep: number;
  simplifyMm: number;
}

export function generateTopography(
  params: TopographyParams,
  widthMm: number,
  heightMm: number,
): PathData[] {
  const w = Math.round(widthMm * PX_PER_MM);
  const h = Math.round(heightMm * PX_PER_MM);
  const step = params.sampleStep * PX_PER_MM;

  const cols = Math.floor(w / step);
  const rows = Math.floor(h / step);
  if (cols < 1 || rows < 1) return [];

  // Sample the noise field ONCE at every grid point.
  const source = new NoiseFieldSource(w, h, {
    scale: params.noiseScale * PX_PER_MM,
    seed: params.seed,
    octaves: params.octaves,
  });
  const grid = new Float64Array((cols + 1) * (rows + 1));
  for (let iy = 0; iy <= rows; iy++) {
    const y = iy * step;
    const rowOff = iy * (cols + 1);
    for (let ix = 0; ix <= cols; ix++) {
      grid[rowOff + ix] = source.sample(ix * step, y);
    }
  }

  const allPaths: PathData[] = [];

  for (let i = 1; i <= params.levels; i++) {
    const level = i / (params.levels + 1);
    const paths = marchingSquaresFromGrid(grid, cols, rows, step, level);
    allPaths.push(...paths);
  }

  if (params.simplifyMm > 0) {
    simplifyPaths(allPaths, params.simplifyMm);
  }

  return allPaths;
}


export function normalizeTopographyParams(raw: Record<string, unknown>): TopographyParams {
  return {
    noiseScale: (raw.noiseScale as number) ?? 30,
    octaves: (raw.octaves as number) ?? 3,
    seed: raw.seed as number | undefined,
    levels: (raw.levels as number) ?? 5,
    sampleStep: (raw.sampleStep as number) ?? 2,
    simplifyMm: (raw.simplifyMm as number) ?? 0.3,
  };
}
export function defaultTopographyParams(): TopographyParams {
  return {
    noiseScale: 30,
    octaves: 3,
    levels: 5,
    sampleStep: 2,
    simplifyMm: 0.3,
  };
}
