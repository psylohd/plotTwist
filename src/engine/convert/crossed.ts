import type { RasterSource } from "../raster/source";
import type { PathData } from "../types";
import { kernelAvg } from "./kernel";

export interface CrossedParams {
  /** Threshold levels 0-255, one per pass. Default [217, 180, 144, 108]. */
  levels: [number, number, number, number];
  /** Hatch angles 0-180, one per pass. Default [0, 45, 90, 135]. */
  angles: [number, number, number, number];
  /** Scan-line spacing in pixels. Default 4. */
  spacing: number;
  /** Kernel radius for point sampling (odd, 1-7). Default 1. */
  nibSize: number;
}

/**
 * Cross-hatch bitmap→vector converter.
 *
 * Four passes, each at a different angle and darkness threshold.
 * Each pass scans the image with parallel lines at `angles[level]`;
 * the pen is down where pixel brightness < `levels[level]`.
 */
export function generateCrossed(
  source: RasterSource,
  params: CrossedParams,
): PathData[] {
  const { levels, angles, spacing, nibSize } = params;
  const { width: w, height: h } = source;
  const cx = w / 2;
  const cy = h / 2;
  const allPaths: PathData[] = [];

  const corners: [number, number][] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];

  for (let level = 0; level < 4; level++) {
    const angle = angles[level];
    const rad = (angle * Math.PI) / 180;
    const cosNeg = Math.cos(-rad);
    const sinNeg = Math.sin(-rad);
    const cosPos = Math.cos(rad);
    const sinPos = Math.sin(rad);

    // Rotate image corners by -angle to get scan-space bounding box.
    const rotated = corners.map(([px, py]) => {
      const dx = px - cx;
      const dy = py - cy;
      return {
        x: cx + dx * cosNeg - dy * sinNeg,
        y: cy + dx * sinNeg + dy * cosNeg,
      };
    });

    const minX = Math.min(...rotated.map((p) => p.x));
    const maxX = Math.max(...rotated.map((p) => p.x));
    const minY = Math.min(...rotated.map((p) => p.y));
    const maxY = Math.max(...rotated.map((p) => p.y));

    // Build zig-zag scan path in scan-space, rotate back to image-space.
    const numRows = Math.ceil((maxY - minY) / spacing);
    const numCols = Math.ceil((maxX - minX) / spacing);
    const points: { x: number; y: number }[] = [];

    for (let row = 0; row <= numRows; row++) {
      const sy = minY + row * spacing;
      const goRight = row % 2 === 0;

      if (goRight) {
        for (let col = 0; col <= numCols; col++) {
          const sx = minX + col * spacing;
          const dx = sx - cx;
          const dy = sy - cy;
          points.push({
            x: cx + dx * cosPos - dy * sinPos,
            y: cy + dx * sinPos + dy * cosPos,
          });
        }
      } else {
        for (let col = numCols; col >= 0; col--) {
          const sx = minX + col * spacing;
          const dx = sx - cx;
          const dy = sy - cy;
          points.push({
            x: cx + dx * cosPos - dy * sinPos,
            y: cy + dx * sinPos + dy * cosPos,
          });
        }
      }
    }

    // Walk scan points, tracking pen state against threshold.
    const threshold = levels[level];
    let penDown = false;
    let polyline: number[] = [];

    const flush = () => {
      if (polyline.length >= 4) {
        allPaths.push({
          segments: new Float64Array(polyline),
          closed: false,
        });
      }
      polyline = [];
    };

    for (const pt of points) {
      // Out-of-bounds points act as pen-up.
      if (pt.x < 0 || pt.x >= w || pt.y < 0 || pt.y >= h) {
        if (penDown) {
          flush();
          penDown = false;
        }
        continue;
      }

      const pixelValue = kernelAvg(source, pt.x, pt.y, nibSize) * 255;
      const shouldDraw = pixelValue < threshold;

      if (shouldDraw && !penDown) {
        // UP → DOWN: start new polyline.
        polyline.push(pt.x, pt.y);
        penDown = true;
      } else if (shouldDraw && penDown) {
        // Stay DOWN: extend polyline.
        polyline.push(pt.x, pt.y);
      } else if (!shouldDraw && penDown) {
        // DOWN → UP: finalize polyline.
        flush();
        penDown = false;
      }
      // UP → UP: nothing.
    }

    // Close any open polyline at end of scan.
    flush();
  }

  return allPaths;
}

export function defaultCrossedParams(): CrossedParams {
  return {
    levels: [217, 180, 144, 108],
    angles: [0, 45, 90, 135],
    spacing: 4,
    nibSize: 1,
  };
}
