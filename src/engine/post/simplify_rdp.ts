/**
 * Pure Ramer-Douglas-Peucker polyline simplification.
 * No Paper.js dependency — works on flat Float64Array [x1,y1, x2,y2, ...].
 *
 * Returns a new Float64Array with redundant collinear points removed.
 */
export function simplifyRDP(
  segments: Float64Array,
  epsilon: number,
): Float64Array {
  if (segments.length < 6) return segments; // need at least 3 points

  const n = segments.length / 2;
  const keep = new Uint8Array(n);

  // Mark first and last as kept
  keep[0] = 1;
  keep[n - 1] = 1;

  simplifyRecursive(segments, epsilon, 0, n - 1, keep);

  // Build output
  let outLen = 0;
  for (let i = 0; i < n; i++) {
    if (keep[i]) outLen++;
  }
  const out = new Float64Array(outLen * 2);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (keep[i]) {
      out[j * 2] = segments[i * 2];
      out[j * 2 + 1] = segments[i * 2 + 1];
      j++;
    }
  }
  return out;
}

function simplifyRecursive(
  seg: Float64Array,
  eps: number,
  start: number,
  end: number,
  keep: Uint8Array,
): void {
  if (end <= start + 1) return;

  const sx = seg[start * 2];
  const sy = seg[start * 2 + 1];
  const ex = seg[end * 2];
  const ey = seg[end * 2 + 1];
  const dx = ex - sx;
  const dy = ey - sy;
  const lenSq = dx * dx + dy * dy;

  let maxDist = 0;
  let maxIdx = start;

  for (let i = start + 1; i < end; i++) {
    const px = seg[i * 2];
    const py = seg[i * 2 + 1];
    const dist = lenSq < 1e-12
      ? Math.hypot(px - sx, py - sy)
      : Math.abs(dy * px - dx * py + ex * sy - ey * sx) / Math.sqrt(lenSq);
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > eps) {
    keep[maxIdx] = 1;
    simplifyRecursive(seg, eps, start, maxIdx, keep);
    simplifyRecursive(seg, eps, maxIdx, end, keep);
  }
}
