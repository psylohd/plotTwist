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
  /** Wave line direction in degrees: 0 = horizontal, 90 = vertical. */
  angle: number;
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
    contrast, blackPoint, whitePoint, blur, simplifyMm, angle,
  } = params;
  const { width, height } = source;
  const angleRad = (angle * Math.PI) / 180;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  // normal (perpendicular to wave direction) — displacement goes this way
  const nx = -sinA;
  const ny = cosA;

  // Perpendicular extent of the image: spacing lines across this
  const perpExtent = Math.abs(width * sinA) + Math.abs(height * cosA);
  const rowH = perpExtent / lines;
  const bRange = whitePoint - blackPoint || 1;
  const paths: PathData[] = [];
  const blurRadius = blur > 0 ? Math.round(blur / xstep) : 0;

  const cx = width / 2;
  const cy = height / 2;
  // diagonal — each line can span at most this much t-range
  const diagLen = Math.sqrt(width * width + height * height);
  const maxSamples = Math.ceil(diagLen / xstep) + 1;

  for (let li = 0; li < lines; li++) {
    const normOff = (li - (lines - 1) / 2) * rowH;
    // reference point for this line: center + offset along normal
    const refX = cx + normOff * nx;
    const refY = cy + normOff * ny;
    // Find the t range where the line (ref + t*dir) is inside the image.
    // x ∈ [0, w-1]  =>  t ∈ solve(0 <= refX + t*cosA < w)
    // y ∈ [0, h-1]  =>  t ∈ solve(0 <= refY + t*sinA < h)
    // The valid range is the intersection of the two.
    let tLo = -diagLen / 2;
    let tHi = diagLen / 2;

    if (Math.abs(cosA) > 1e-12) {
      const tx1 = -refX / cosA;
      const tx2 = (width - 1 - refX) / cosA;
      const txMin = Math.min(tx1, tx2);
      const txMax = Math.max(tx1, tx2);
      tLo = Math.max(tLo, txMin);
      tHi = Math.min(tHi, txMax);
    }
    if (Math.abs(sinA) > 1e-12) {
      const ty1 = -refY / sinA;
      const ty2 = (height - 1 - refY) / sinA;
      const tyMin = Math.min(ty1, ty2);
      const tyMax = Math.max(ty1, ty2);
      tLo = Math.max(tLo, tyMin);
      tHi = Math.min(tHi, tyMax);
    }

    if (tLo >= tHi) continue; // line misses image

    const numSamples = Math.min(maxSamples, Math.ceil((tHi - tLo) / xstep) + 1);
    if (numSamples < 2) continue;

    // Pre-sample raw brightness along the line
    const raw = new Float64Array(numSamples);
    for (let si = 0; si < numSamples; si++) {
      const t = tLo + si * xstep;
      raw[si] = source.sample(refX + t * cosA, refY + t * sinA);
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

      const t = tLo + si * xstep;
      const sx = refX + t * cosA;
      const sy = refY + t * sinA;
      const disp = Math.sin(phase) * prevAmp;
      const wx = sx + disp * nx;
      const wy = sy + disp * ny;
      phase += Math.min(frequency / xstep, Math.PI / 4);

      pts[si * 2] = Math.max(0, Math.min(width - 1, wx));
      pts[si * 2 + 1] = Math.max(0, Math.min(height - 1, wy));
    }

    paths.push({ segments: pts, closed: false });
  }

  if (simplifyMm > 0) {
    simplifyPaths(paths, simplifyMm);
  }

  return paths;
}

export function defaultWaveParams(): WaveParams {
  return {
    lines: 160,
    xstep: 1,
    amplitude: 12,
    frequency: 0.5,
    contrast: 0.8,
    blackPoint: 30,
    whitePoint: 220,
    blur: 10,
    simplifyMm: 0,
    angle: 0,
  };
}
