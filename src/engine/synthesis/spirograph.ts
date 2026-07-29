import {
  computeSpirographRaw,
  type SpirographParams,
  type Wheel,
  automaticRevolutions,
} from "./spirograph_raw";
import { simplifyRDP } from "../post/simplify_rdp";
import { PX_PER_MM } from "../constants";
import type { PathData } from "../types";

export type { SpirographParams, Wheel };
export { automaticRevolutions };

/**
 * Generate spirograph path data from params.
 * Returns flat segment data — no Paper.js.
 */
export function generateSpirograph(params: SpirographParams): PathData {
  const raw = computeSpirographRaw(params);
  const simplified = simplifyRDP(raw, 0.2 * PX_PER_MM);
  // Only close if first and last points are near-identical (floating point tolerance)
  const len = simplified.length;
  const closed = len >= 4 &&
    Math.hypot(simplified[0] - simplified[len - 2], simplified[1] - simplified[len - 1]) < 0.5;
  return { segments: simplified, closed };
}

export function defaultSpirographParams(): SpirographParams {
  return {
    outerRadius: 60,
    wheels: [{ radius: 37, penOffset: 45 }],
    revolutions: 20,
    resolution: 240,
    autoRevolutions: true,
  };
}

export function normalizeSpirographParams(raw: Record<string, unknown>): SpirographParams {
  if (Array.isArray(raw.wheels) && (raw.wheels as Wheel[]).length > 0) {
    return {
      outerRadius: (raw.outerRadius as number) ?? 60,
      wheels: raw.wheels as Wheel[],
      revolutions: (raw.revolutions as number) ?? 20,
      resolution: (raw.resolution as number) ?? 360,
      autoRevolutions: (raw.autoRevolutions as boolean) ?? true,
    };
  }
  const inner = (raw.innerRadius as number) ?? 37;
  const pen = (raw.penOffset as number) ?? 45;
  return {
    outerRadius: (raw.outerRadius as number) ?? 60,
    wheels: [{ radius: inner, penOffset: pen }],
    revolutions: (raw.revolutions as number) ?? 20,
    resolution: (raw.resolution as number) ?? 360,
    autoRevolutions: (raw.autoRevolutions as boolean) ?? true,
  };
}
