import type { Point } from "./types/canvas";

/**
 * Manages canvas viewport state: zoom, pan, rotation.
 * All coords in "world" space (mm × PX_PER_MM pixels).
 */
export class Viewport {
  zoom = 1;
  centerX = 0;
  centerY = 0;
  rotation = 0;

  /** Canvas pixel dimensions. */
  width = 0;
  height = 0;

  /** Convert screen (canvas pixel) coords to world coords. */
  screenToWorld(sx: number, sy: number): Point {
    // Undo: translate to center, scale by 1/zoom, rotate by -rotation
    const cx = this.width / 2;
    const cy = this.height / 2;
    const dx = (sx - cx) / this.zoom;
    const dy = (sy - cy) / this.zoom;
    // Rotation (simplified: only zoom+pan, rotation applied later if needed)
    const angle = -this.rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: dx * cos - dy * sin + this.centerX,
      y: dx * sin + dy * cos + this.centerY,
    };
  }

  /** Convert world coords to screen (canvas pixel) coords. */
  worldToScreen(wx: number, wy: number): Point {
    const angle = this.rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = wx - this.centerX;
    const dy = wy - this.centerY;
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;
    const cx = this.width / 2;
    const cy = this.height / 2;
    return {
      x: rx * this.zoom + cx,
      y: ry * this.zoom + cy,
    };
  }

  /** Zoom toward a screen-space point. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.max(0.05, Math.min(20, this.zoom * factor));
    const after = this.screenToWorld(sx, sy);
    this.centerX += before.x - after.x;
    this.centerY += before.y - after.y;
  }

  /** Pan by screen-space delta. */
  pan(sdx: number, sdy: number): void {
    this.centerX -= sdx / this.zoom;
    this.centerY -= sdy / this.zoom;
  }
}
