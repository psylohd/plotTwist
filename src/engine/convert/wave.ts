import type { RasterSource } from "../raster/source";
import type { PathData } from "../types";
import { simplifyPaths } from "../post/simplify";

export interface WaveParams {
  lines: number;
  xstep: number;
  amplitude: number;
  frequency: number;
  contrast: number;
  blackPoint: number;
  whitePoint: number;
  blur: number;
  simplifyMm: number;
}

/** 1D box blur via sliding window — O(n) independent of radius. */
function boxBlur1D(data: Float64Array, radius: number): Float64Array {
  const n = data.length;
  if (radius <= 0 || n === 0) return data;
  const result = new Float64Array(n);
  let sum = 0;
  let count = 0;

  for (let j = 0; j <= Math.min(radius, n - 1); j++) {
    sum += data[j];
    count++;
  }

  for (let i = 0; i < n; i++) {
    result[i] = sum / count;
    const addIdx = i + radius + 1;
    if (addIdx < n) { sum += data[addIdx]; count++; }
    const removeIdx = i - radius;
    if (removeIdx >= 0) { sum -= data[removeIdx]; count--; }
  }

  return result;
}

export function generateWave(
  source: RasterSource,
  params: WaveParams,
): PathData[] {
  const {
    lines, xstep, amplitude, frequency,
    contrast, blackPoint, whitePoint, blur, simplifyMm,
  } = params;
  const { width, height } = source;

  const rowH = height / lines;
  const bRange = whitePoint - blackPoint || 1;
  const paths: PathData[] = [];
  const numSamples = Math.ceil(width / xstep);
  const blurRadius = blur > 0 ? Math.round(blur / xstep) : 0;

  for (let li = 0; li < lines; li++) {
    const baseY = li * rowH + rowH / 2;

    // Pre-sample raw brightness
    const raw = new Float64Array(numSamples);
    for (let si = 0; si < numSamples; si++) {
      raw[si] = source.sample(si * xstep, baseY);
    }

    const brightnesses = blurRadius > 0 ? boxBlur1D(raw, blurRadius) : raw;

    const pts = new Float64Array(numSamples * 2);
    let phase = 0;
    let prevAmp = -1;

    for (let si = 0; si < numSamples; si++) {
      const brightness = brightnesses[si];
      const bClamped = Math.max(0, Math.min(1,
        (brightness - blackPoint / 255) / (bRange / 255),
      ));
      const targetAmp = amplitude * contrast * (1 - bClamped);

      if (prevAmp < 0) prevAmp = targetAmp;
      prevAmp = prevAmp * 0.7 + targetAmp * 0.3;

      const x = si * xstep;
      const wy = baseY + Math.sin(phase) * prevAmp;
      phase += Math.min(frequency / xstep, Math.PI / 4);

      pts[si * 2] = x;
      pts[si * 2 + 1] = Math.max(0, Math.min(height - 1, wy));
    }

    if (numSamples > 1) {
      paths.push({ segments: pts, closed: false });
    }
  }

  if (simplifyMm > 0) {
    simplifyPaths(paths, simplifyMm);
  }

  return paths;
}

export function defaultWaveParams(): WaveParams {
  return {
    lines: 120,
    xstep: 3,
    amplitude: 6,
    frequency: 0.04,
    contrast: 0.8,
    blackPoint: 30,
    whitePoint: 220,
    blur: 10,
    simplifyMm: 0.3,
  };
}
