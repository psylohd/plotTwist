import type { PathItem, GroupItem, RasterItem, CanvasItem, BBox, Point } from "./types/canvas";
import { Viewport } from "./viewport";

const HANDLE_RADIUS = 6;
const SELECTION_COLOR = "#4a9eff";
const DOC_BG = "#ffffff";
const DOC_BORDER = "#666666";

/**
 * Pure Canvas 2D renderer. Draws layers, selection UI, and document outline
 * in a single pass. Stateless — takes viewport + layers as arguments.
 */
export function render(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  layers: LayerRenderData[],
  selection: SelectionRenderData | null,
  docSize: { width: number; height: number },
): void {
  const { width, height } = ctx.canvas;

  // Clear
  ctx.clearRect(0, 0, width, height);

  // Background
  ctx.fillStyle = "#f0f0f0";
  ctx.fillRect(0, 0, width, height);

  // Document
  drawDocument(ctx, vp, docSize);

  // Layers (back-to-front: layers[last] drawn first)
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible) continue;
    if (layer.clip) {
      // Apply VP once, clip, then draw items without re-applying VP.
      ctx.save();
      applyViewport(ctx, vp);
      ctx.beginPath();
      ctx.rect(layer.clip.x, layer.clip.y, layer.clip.w, layer.clip.h);
      ctx.clip();
      for (const item of layer.items) {
        if (!item.visible) continue;
        drawItemNoViewport(ctx, item as PathItem);
      }
      ctx.restore();
    } else {
      for (const item of layer.items) {
        if (!item.visible) continue;
        drawItem(ctx, vp, item);
      }
    }
  }

  // Selection UI
  if (selection) drawSelection(ctx, vp, selection);
}

// ---------------------------------------------------------------------------
// Layer data (subset needed for rendering)
// ---------------------------------------------------------------------------

export interface LayerRenderData {
  id: string;
  visible: boolean;
  items: CanvasItem[];
  /** Optional clip rect in document pixels — renders only within this region. */
  clip?: { x: number; y: number; w: number; h: number };
}

export interface SelectionRenderData {
  bounds: BBox;
  items: CanvasItem[];
}

// ---------------------------------------------------------------------------
// Item drawing
// ---------------------------------------------------------------------------

function drawItem(ctx: CanvasRenderingContext2D, vp: Viewport, item: CanvasItem): void {
  ctx.save();
  applyViewport(ctx, vp);

  ctx.translate(item.x, item.y);
  ctx.rotate((item.rotation * Math.PI) / 180);
  ctx.scale(item.scaleX, item.scaleY);

  ctx.globalAlpha = item.type === "raster" ? (item as RasterItem).opacity
    : item.type === "path" ? (item as PathItem).opacity
    : 1;

  if (item.type === "path") {
    drawPath(ctx, item as PathItem);
  } else if (item.type === "group") {
    drawGroup(ctx, vp, item as GroupItem);
  } else if (item.type === "raster") {
    drawRaster(ctx, item as RasterItem);
  }

  ctx.restore();
}

/** Like drawItem but assumes VP is already in the CTM (caller applied it). */
function drawItemNoViewport(ctx: CanvasRenderingContext2D, item: PathItem): void {
  ctx.save();

  ctx.translate(item.x, item.y);
  ctx.rotate((item.rotation * Math.PI) / 180);
  ctx.scale(item.scaleX, item.scaleY);

  ctx.globalAlpha = item.opacity;

  drawPath(ctx, item);

  ctx.restore();
}
function applyViewport(ctx: CanvasRenderingContext2D, vp: Viewport): void {
  const cx = vp.width / 2;
  const cy = vp.height / 2;
  ctx.translate(cx, cy);
  ctx.scale(vp.zoom, vp.zoom);
  ctx.rotate((vp.rotation * Math.PI) / 180);
  ctx.translate(-vp.centerX, -vp.centerY);
}

function drawPath(ctx: CanvasRenderingContext2D, p: PathItem): void {
  const seg = p.segments;
  if (seg.length < 4) return;

  ctx.beginPath();
  ctx.moveTo(seg[0], seg[1]);
  for (let i = 2; i < seg.length; i += 2) {
    ctx.lineTo(seg[i], seg[i + 1]);
  }
  if (p.closed) ctx.closePath();

  ctx.strokeStyle = p.strokeColor;
  ctx.lineWidth = p.strokeWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function drawGroup(ctx: CanvasRenderingContext2D, vp: Viewport, g: GroupItem): void {
  if (g.matrix && g.matrix.length >= 6) {
    ctx.transform(g.matrix[0], g.matrix[1], g.matrix[2], g.matrix[3], g.matrix[4], g.matrix[5]);
  }
  for (const child of g.children) {
    drawItem(ctx, vp, child);
  }
}

function drawRaster(ctx: CanvasRenderingContext2D, r: RasterItem): void {
  const img = r.image;
  if (!img || !img.complete) return;
  ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
}

// ---------------------------------------------------------------------------
// Document outline
// ---------------------------------------------------------------------------

function drawDocument(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  docSize: { width: number; height: number },
): void {
  ctx.save();
  applyViewport(ctx, vp);

  // Draw document area
  ctx.fillStyle = DOC_BG;
  ctx.fillRect(0, 0, docSize.width, docSize.height);

  // Draw document border
  ctx.strokeStyle = DOC_BORDER;
  ctx.lineWidth = 1.5 / vp.zoom;
  ctx.strokeRect(0, 0, docSize.width, docSize.height);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Selection UI
// ---------------------------------------------------------------------------

function drawSelection(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sel: SelectionRenderData,
): void {
  const b = sel.bounds;
  if (b.width <= 0 || b.height <= 0) return;

  ctx.save();
  applyViewport(ctx, vp);

  const r = HANDLE_RADIUS / vp.zoom;
  const lw = 1.5 / vp.zoom;

  // Dashed outline
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = lw;
  ctx.setLineDash([6 / vp.zoom, 3 / vp.zoom]);
  ctx.strokeRect(b.x, b.y, b.width, b.height);
  ctx.setLineDash([]);

  // Rotate handle (above top-center)
  const cx = b.x + b.width / 2;
  const ry = b.y - 20 / vp.zoom;

  ctx.beginPath();
  ctx.moveTo(cx, b.y);
  ctx.lineTo(cx, ry);
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = lw;
  ctx.stroke();

  drawHandle(ctx, cx, ry, r * 1.2, vp.zoom);

  // 8 resize handles
  const positions: [number, number][] = [
    [b.x, b.y],                    // nw
    [cx, b.y],                     // n
    [b.x + b.width, b.y],          // ne
    [b.x + b.width, b.y + b.height / 2], // e
    [b.x + b.width, b.y + b.height],     // se
    [cx, b.y + b.height],                // s
    [b.x, b.y + b.height],               // sw
    [b.x, b.y + b.height / 2],           // w
  ];

  for (const [hx, hy] of positions) {
    drawHandle(ctx, hx, hy, r, vp.zoom);
  }

  ctx.restore();
}

function drawHandle(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, r: number, _zoom: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = 1.5 / _zoom;
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Bounds computation (for selection)
// ---------------------------------------------------------------------------

export function computeItemBounds(item: CanvasItem): BBox | null {
  if (item.type === "path") {
    return computePathBounds(item as PathItem);
  }
  if (item.type === "group") {
    return computeGroupBounds(item as GroupItem);
  }
  if (item.type === "raster") {
    const r = item as RasterItem;
    if (!r.image || !r.image.complete) return null;
    return { x: -r.image.width / 2, y: -r.image.height / 2, width: r.image.width, height: r.image.height };
  }
  return null;
}

export function computeLayerBounds(items: CanvasItem[]): BBox | null {
  let bounds: BBox | null = null;
  for (const item of items) {
    const ib = computeItemBounds(item);
    if (!ib) continue;
    // Transform bounds by item's position/scale/rotation (simplified: just position)
    const tx = item.x + ib.x * item.scaleX;
    const ty = item.y + ib.y * item.scaleY;
    const tw = ib.width * item.scaleX;
    const th = ib.height * item.scaleY;
    if (!bounds) {
      bounds = { x: tx, y: ty, width: tw, height: th };
    } else {
      const x1 = Math.min(bounds.x, tx);
      const y1 = Math.min(bounds.y, ty);
      const x2 = Math.max(bounds.x + bounds.width, tx + tw);
      const y2 = Math.max(bounds.y + bounds.height, ty + th);
      bounds = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    }
  }
  return bounds;
}

function computePathBounds(p: PathItem): BBox | null {
  const seg = p.segments;
  if (seg.length < 2) return null;
  let minX = seg[0], minY = seg[1], maxX = seg[0], maxY = seg[1];
  for (let i = 2; i < seg.length; i += 2) {
    if (seg[i] < minX) minX = seg[i];
    if (seg[i] > maxX) maxX = seg[i];
    if (seg[i + 1] < minY) minY = seg[i + 1];
    if (seg[i + 1] > maxY) maxY = seg[i + 1];
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function computeGroupBounds(g: GroupItem): BBox | null {
  let bounds: BBox | null = null;
  for (const child of g.children) {
    const ib = computeItemBounds(child);
    if (!ib) continue;
    const tx = child.x + ib.x * child.scaleX;
    const ty = child.y + ib.y * child.scaleY;
    const tw = ib.width * child.scaleX;
    const th = ib.height * child.scaleY;
    if (!bounds) {
      bounds = { x: tx, y: ty, width: tw, height: th };
    } else {
      const x1 = Math.min(bounds.x, tx);
      const y1 = Math.min(bounds.y, ty);
      const x2 = Math.max(bounds.x + bounds.width, tx + tw);
      const y2 = Math.max(bounds.y + bounds.height, ty + th);
      bounds = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    }
  }
  return bounds;
}
