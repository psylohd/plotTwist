import type { RasterSource } from "./raster/source";

/** Raw polyline data — no rendering library dependency. */
export interface PathData {
  /** Flat [x1, y1, x2, y2, ...] in local coordinates. */
  segments: Float64Array;
  /** Whether the first and last point connect. */
  closed: boolean;
}

/**
 * Every converter is a pure function: (source, params) → path data.
 * Stateless and serializable — params can be stored in layer metadata.
 */
export type ConverterFn<P = Record<string, unknown>> = (
  source: RasterSource,
  params: P,
) => PathData[];

export interface PostOptions {
  /** RDP simplification tolerance in mm. 0 = no simplification. */
  simplifyEpsilon?: number;
  /** Number of Chaikin smoothing passes. 0 = no smoothing. */
  smoothIterations?: number;
  /** Reorder paths to minimize pen-up travel distance. */
  orderPaths?: boolean;
  /** Scale and center to fit document bounds (in mm). */
  scaleToFit?: { width: number; height: number };
}
