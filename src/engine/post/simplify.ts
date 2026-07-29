import { PX_PER_MM } from "../constants";
import { simplifyRDP } from "./simplify_rdp";
import type { PathData } from "../types";

/**
 * Apply Ramer-Douglas-Peucker simplification in-place on PathData arrays.
 *
 * `epsilonMm` is the maximum allowed deviation in millimeters.
 */
export function simplifyPaths(
  paths: PathData[],
  epsilonMm: number,
): void {
  if (epsilonMm <= 0) return;
  const tolerance = epsilonMm * PX_PER_MM;
  for (let i = 0; i < paths.length; i++) {
    paths[i] = {
      ...paths[i],
      segments: simplifyRDP(paths[i].segments, tolerance),
    };
  }
}
