import type { RasterSource } from "../raster/source";
import type { PathData } from "../types";
import { kernelAvg } from "./kernel";

export interface SpiralParams {
  levels: [number, number, number, number]; // 0-255 each
  spacing: number; // 1-20 px
  nibSize: number; // 1-7 odd
  roundShape: boolean;
  resolution: number; // 1-36 per degree
}

export function generateSpiral(
  source: RasterSource,
  params: SpiralParams,
): PathData[] {
  const { levels, spacing, nibSize, roundShape, resolution } = params;
  const { width: w, height: h } = source;
  const cx = w / 2;
  const cy = h / 2;

  const maxRadius = roundShape
    ? w / 2
    : Math.sqrt((w / 2) ** 2 + (h / 2) ** 2);
  const numCycles = Math.floor(maxRadius / spacing);
  const stepsPerRev = 360 * resolution;
  const totalSteps = stepsPerRev * numCycles;

  let levelId = 0;
  let penState = false; // UP = false, DOWN = true
  let currentPolyline: number[] = [];
  const paths: PathData[] = [];

  for (let i = 0; i <= totalSteps; i++) {
    // Advance level at the start of each revolution (not at i=0)
    if (i > 0 && i % stepsPerRev === 0) {
      levelId = (levelId + 1) % 4;
    }
    const fraction = i / totalSteps;
    const radius = maxRadius * (1 - fraction);
    const theta = (i * 2 * Math.PI) / stepsPerRev;
    const x = Math.cos(theta) * radius + cx;
    const y = Math.sin(theta) * radius + cy;

    let pixelValue: number;
    if (x < 0 || x >= w || y < 0 || y >= h) {
      pixelValue = 999; // forces pen UP
    } else {
      pixelValue = kernelAvg(source, x, y, nibSize) * 255;
    }

    const shouldBeDown = pixelValue < levels[levelId];

    if (shouldBeDown && !penState) {
      penState = true;
      currentPolyline = [x, y];
    } else if (shouldBeDown && penState) {
      currentPolyline.push(x, y);
    } else if (!shouldBeDown && penState) {
      penState = false;
      if (currentPolyline.length >= 4) {
        paths.push({
          segments: new Float64Array(currentPolyline),
          closed: false,
        });
      }
      currentPolyline = [];
    }
  }

  // Finalize last polyline if pen is still down
  if (penState && currentPolyline.length >= 4) {
    paths.push({
      segments: new Float64Array(currentPolyline),
      closed: false,
    });
  }

  return paths;
}

export function defaultSpiralParams(): SpiralParams {
  return {
    levels: [180, 108, 180, 108],
    spacing: 2,
    nibSize: 1,
    roundShape: false,
    resolution: 10,
  };
}
