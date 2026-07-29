import { createNoise2D } from "simplex-noise";
import type { RasterSource } from "./source";

// ---- seeded PRNG (mulberry32) ----

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- params ----

export interface NoiseFieldParams {
  /** Spatial scale in px. Smaller = more detail. */
  scale: number;
  /** Deterministic seed. */
  seed?: number;
  /** Fractal octaves (1 = single octave). */
  octaves?: number;
  /** Amplitude falloff per octave. */
  persistence?: number;
  /** Frequency multiplier per octave. */
  lacunarity?: number;
  /** Domain warping displacement. 0 = no warp. */
  warpStrength?: number;
  /** Warp noise scale (independent of main scale). */
  warpScale?: number;
}

// ---- source ----

/** 2D noise function signature. */
export type Noise2D = (x: number, y: number) => number;

/**
 * Procedural scalar field backed by simplex noise.
 *
 * Supports fractal octaves and domain warping.
 * Output is remapped from [-1, 1] to [0, 1].
 */
export class NoiseFieldSource implements RasterSource {
  readonly width: number;
  readonly height: number;

  private _noise: Noise2D;
  private _params: Required<NoiseFieldParams>;
  private _warpNoise?: Noise2D;

  constructor(width: number, height: number, params: NoiseFieldParams) {
    this.width = width;
    this.height = height;

    const rng =
      params.seed != null ? mulberry32(params.seed) : undefined;
    this._noise = createNoise2D(rng);

    // Use a separate seeded noise for warping so warp is independent
    const warpSeed =
      params.seed != null ? params.seed + 0xdeadbeef : undefined;
    const warpRng =
      warpSeed != null ? mulberry32(warpSeed) : undefined;
    this._warpNoise =
      params.warpStrength && params.warpStrength > 0
        ? createNoise2D(warpRng)
        : undefined;

    this._params = {
      scale: params.scale,
      seed: params.seed ?? 0,
      octaves: params.octaves ?? 1,
      persistence: params.persistence ?? 0.5,
      lacunarity: params.lacunarity ?? 2.0,
      warpStrength: params.warpStrength ?? 0,
      warpScale: params.warpScale ?? params.scale * 2,
    };
  }

  sample(x: number, y: number): number {
    const p = this._params;
    let sx = x / p.scale;
    let sy = y / p.scale;

    // Domain warp
    if (this._warpNoise && p.warpStrength > 0) {
      const ws = p.warpScale;
      const dx = this._warpNoise(sx / ws, sy / ws) * p.warpStrength;
      const dy =
        this._warpNoise(sx / ws + 5.2, sy / ws + 1.3) *
        p.warpStrength;
      sx += dx;
      sy += dy;
    }

    // Fractal sum
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;

    for (let o = 0; o < p.octaves; o++) {
      value += this._noise(sx * frequency, sy * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= p.persistence;
      frequency *= p.lacunarity;
    }

    // Normalize and remap from [-1, 1] to [0, 1]
    return (value / maxValue) * 0.5 + 0.5;
  }

  sampleColor(_x: number, _y: number): [number, number, number] {
    const v = this.sample(_x, _y);
    return [v, v, v];
  }
}
