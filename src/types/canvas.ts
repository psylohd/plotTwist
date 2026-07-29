/** Flat 2D point. */
export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned bounding box. */
export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Base for all drawable items in a canvas layer. */
export interface CanvasItem {
  id: string;
  type: "path" | "group" | "raster";
  layerId: string;
  visible: boolean;
  /** World-space position (translation). */
  x: number;
  y: number;
  /** Scale factors (1 = identity). */
  scaleX: number;
  scaleY: number;
  /** Rotation in degrees. */
  rotation: number;
}

/** A single stroked path (open or closed polyline). */
export interface PathItem extends CanvasItem {
  type: "path";
  /** Flat [x1, y1, x2, y2, ...] in local (untransformed) space. */
  segments: Float64Array;
  closed: boolean;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
}

/** A group of items sharing a parent transform matrix. */
export interface GroupItem extends CanvasItem {
  type: "group";
  children: CanvasItem[];
  /** 2D affine matrix [a, b, c, d, tx, ty]. */
  matrix: Float64Array;
}

/** A raster (bitmap) item backed by an HTMLImageElement. */
export interface RasterItem extends CanvasItem {
  type: "raster";
  image: HTMLImageElement;
  opacity: number;
}
