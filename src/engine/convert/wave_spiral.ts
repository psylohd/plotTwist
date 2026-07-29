import type { RasterSource } from "../raster/source";
import type { PathData } from "../types";
import { simplifyPaths } from "../post/simplify";

export interface WaveSpiralParams {
  /** Distance between spiral arms in pixels. */
  spacing: number;
  /** Sampling step along the spiral in pixels. */
  xstep: number;
  /** Wave displacement amplitude in pixels. */
  amplitude: number;
  /** Sine wave frequency (cycles per sample). */
  frequency: number;
  /** Contrast multiplier for amplitude. 1 = full. */
  contrast: number;
  /** Black point (0-255). */
  blackPoint: number;
  /** White point (0-255). */
  whitePoint: number;
  /** 1D blur radius in pixels along the spiral. */
  blur: number;
  /** Simplify tolerance in mm (0 = none). */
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
    const removeIdx = i - radius;
    if (removeIdx >= 0) {
      sum -= data[removeIdx];
      count--;
    }
    const addIdx = i + radius + 1;
    if (addIdx < n) {
      sum += data[addIdx];
      count++;
    }
  }

  return result;
}

/**
 * Wave Spiral — bitmap→vector converter.
 *
 * Samples brightness along an Archimedean spiral from the image center,
 * then displaces points perpendicular to the spiral by a sine wave whose
 * amplitude is modulated by local brightness. Paths are clipped to the
 * image boundary; segments crossing outside are split.
 */
export function generateWaveSpiral(
  source: RasterSource,
  params: WaveSpiralParams,
): PathData[] {
  const {
    spacing, xstep, amplitude, frequency,
    contrast, blackPoint, whitePoint, blur, simplifyMm,
  } = params;
  const { width: w, height: h } = source;
  const cx = w / 2;
  const cy = h / 2;
  // Distance from center to farthest corner — spiral stops here
  const maxR = Math.sqrt(cx * cx + cy * cy);
  // Archimedean spiral: r(θ) = a·θ, arm spacing = 2π·a
  const a = spacing / (2 * Math.PI);
  const maxTheta = maxR / a;
  const bRange = whitePoint - blackPoint || 1;
  const blurRadius = blur > 0 ? Math.round(blur / xstep) : 0;

  // ── Pass 1: generate all sample points along the spiral ──────────

  interface Sample {
    x: number;
    y: number;
    brightness: number;
    inBounds: boolean;
  }
  const samples: Sample[] = [];

  let theta = 0;
  while (theta <= maxTheta) {
    const r = a * theta;
    const sx = cx + r * Math.cos(theta);
    const sy = cy + r * Math.sin(theta);
    const inBounds = sx >= 0 && sx < w && sy >= 0 && sy < h;

    samples.push({
      x: sx,
      y: sy,
      brightness: source.sample(sx, sy),
      inBounds,
    });

    // Adaptive step: maintain ~xstep spatial resolution
    const ds = Math.sqrt(a * a + r * r);
    const dTheta = xstep / Math.max(ds, 1);
    theta += dTheta;
  }

  if (samples.length < 2) return [];

  // ── Pass 2: blur brightness along the spiral ─────────────────────

  const raw = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) raw[i] = samples[i].brightness;
  const brightnesses = blurRadius > 0 ? boxBlur1D(raw, blurRadius) : raw;

  // ── Pass 3: displace and build path segments ─────────────────────

  const paths: PathData[] = [];
  let segPts: number[] = []; // flat [x, y, …]
  let phase = 0;
  let prevAmp = -1;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const brightness = brightnesses[i];
    const bClamped = Math.max(0, Math.min(1,
      (brightness - blackPoint / 255) / (bRange / 255),
    ));
    const targetAmp = amplitude * contrast * (1 - bClamped);

    if (prevAmp < 0) prevAmp = targetAmp;
    prevAmp = prevAmp * 0.7 + targetAmp * 0.3;

    // Spiral tangent at this θ
    const thetaI = (i > 0) ? theta : 0; // approximate — we don't store θ per sample
    // Recompute θ from the sample index (approximate since steps are adaptive)
    // Better: compute tangent from position difference with neighbor
    // Actually, let's compute normal from the spiral geometry at the sample position

    // Tangent direction of Archimedean spiral at polar coords (r, θ):
    //   dx/dθ = a·cos(θ) - r·sin(θ)
    //   dy/dθ = a·sin(θ) + r·cos(θ)
    // Normal (rotate tangent 90° CCW): (-dy/dθ, dx/dθ)
    //   nx = -(a·sin(θ) + r·cos(θ))
    //   ny = a·cos(θ) - r·sin(θ)
    // Normalize by 1/√(a² + r²)

    // Compute r and θ from current position relative to center
    const rx = s.x - cx;
    const ry = s.y - cy;
    const rNow = Math.sqrt(rx * rx + ry * ry);
    if (rNow < 0.5) {
      // At center: tangent is undefined; skip displacement
      const wx = Math.max(0, Math.min(w - 1, s.x));
      const wy = Math.max(0, Math.min(h - 1, s.y));
      if (s.inBounds) {
        segPts.push(wx, wy);
      }
      phase += Math.min(frequency / xstep, Math.PI / 4);
      continue;
    }

    const cosT = rx / rNow;
    const sinT = ry / rNow;

    // Tangent: (a·cosθ - r·sinθ, a·sinθ + r·cosθ)
    // Normal (left): (-(a·sinθ + r·cosθ), a·cosθ - r·sinθ)
    const tnx = -(a * sinT + rNow * cosT);
    const tny = a * cosT - rNow * sinT;
    const tnLen = Math.sqrt(tnx * tnx + tny * tny);
    const nx = tnx / tnLen;
    const ny = tny / tnLen;

    const disp = Math.sin(phase) * prevAmp;
    const wx = s.x + disp * nx;
    const wy = s.y + disp * ny;
    phase += Math.min(frequency / xstep, Math.PI / 4);

    const wInBounds = wx >= 0 && wx < w && wy >= 0 && wy < h;

    if (s.inBounds && wInBounds) {
      segPts.push(
        Math.max(0, Math.min(w - 1, wx)),
        Math.max(0, Math.min(h - 1, wy)),
      );
    } else {
      // Flush current segment if it has enough points
      if (segPts.length >= 4) {
        paths.push({ segments: new Float64Array(segPts), closed: false });
      }
      segPts = [];
    }
  }

  // Flush final segment
  if (segPts.length >= 4) {
    paths.push({ segments: new Float64Array(segPts), closed: false });
  }

  if (simplifyMm > 0) {
    simplifyPaths(paths, simplifyMm);
  }

  return paths;
}

export function defaultWaveSpiralParams(): WaveSpiralParams {
  return {
    spacing: 3,
    xstep: 1,
    amplitude: 8,
    frequency: 0.5,
    contrast: 0.8,
    blackPoint: 30,
    whitePoint: 220,
    blur: 10,
    simplifyMm: 0,
  };
}
