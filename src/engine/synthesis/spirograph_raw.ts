/**
 * Pure-math spirograph computation — zero Paper.js dependency.
 * Suitable for Web Workers and headless environments.
 */

export interface Wheel {
  radius: number;
  penOffset: number;
}

export interface SpirographParams {
  outerRadius: number;
  wheels: Wheel[];
  revolutions: number;
  resolution: number;
  autoRevolutions: boolean;
}

const PX_PER_MM = 3.78;

function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) { const t = b; b = a % b; a = t; }
  return a || 1;
}

function lcm(a: number, b: number): number {
  return Math.abs(Math.round(a * b)) / gcd(a, b) || 1;
}

function wheelRevolutions(ringR: number, wheelR: number): number {
  return wheelR / gcd(ringR - wheelR, wheelR);
}

export function automaticRevolutions(outerRadius: number, wheels: Wheel[]): number {
  let period = 1;
  let prevR = outerRadius;
  for (const w of wheels) {
    if (w.radius <= 0 || w.radius >= prevR) continue;
    period = lcm(period, wheelRevolutions(prevR, w.radius));
    prevR = w.radius;
  }
  return Math.min(Math.round(period) || 1, 200);
}

/**
 * Compute raw spirograph points as a flat Float64Array of [x1,y1, x2,y2, ...].
 * No Paper.js — callers construct paths from the flat data.
 */
export function computeSpirographRaw(params: SpirographParams): Float64Array {
  const { outerRadius, wheels, revolutions: revs, resolution, autoRevolutions } = params;

  const revolutions =
    autoRevolutions && wheels.length > 0
      ? automaticRevolutions(outerRadius, wheels)
      : revs;

  const R = outerRadius * PX_PER_MM;
  const MAX_POINTS = 20000;
  const rawPoints = revolutions * resolution;
  const effResolution = rawPoints > MAX_POINTS
    ? Math.max(40, Math.round(MAX_POINTS / revolutions))
    : resolution;
  const totalPoints = Math.round(revolutions * effResolution);

  const scaled = wheels.map((w) => ({
    radius: w.radius * PX_PER_MM,
    penOffset: w.penOffset * PX_PER_MM,
  }));

  const out = new Float64Array((totalPoints + 1) * 2);

  for (let i = 0; i <= totalPoints; i++) {
    const t = (i / effResolution) * Math.PI * 2;

    let cx = 0, cy = 0;
    let prevR = R;
    let theta = t;

    for (const gear of scaled) {
      const orbitR = prevR - gear.radius;
      if (orbitR <= 0) break;
      cx += orbitR * Math.cos(theta);
      cy += orbitR * Math.sin(theta);
      theta = theta * orbitR / gear.radius;
      prevR = gear.radius;
    }

    const last = scaled[scaled.length - 1];
    out[i * 2]     = cx + last.penOffset * Math.cos(theta);
    out[i * 2 + 1] = cy - last.penOffset * Math.sin(theta);
  }

  return out;
}
