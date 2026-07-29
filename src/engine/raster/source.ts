/**
 * RasterSource — unified pixel-sampling interface.
 *
 * Every raster→vector converter reads through this.
 * Implementations: loaded images, procedural noise fields,
 * distance fields, composite blends.
 */
export interface RasterSource {
  readonly width: number;
  readonly height: number;
  /** Grayscale sample at pixel coords (bilinear). Returns 0..1. */
  sample(x: number, y: number): number;
  /** RGB sample at pixel coords (bilinear). Returns [r,g,b] each 0..1. */
  sampleColor(x: number, y: number): [number, number, number];
}

// ---- Image-backed source ----

export class ImageRasterSource implements RasterSource {
  readonly width: number;
  readonly height: number;
  private _data: Uint8ClampedArray;

  private constructor(data: Uint8ClampedArray, w: number, h: number) {
    this._data = data;
    this.width = w;
    this.height = h;
  }

  /** Create from an already-loaded HTMLImageElement. */
  static fromImage(image: HTMLImageElement): ImageRasterSource {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return new ImageRasterSource(imageData.data, canvas.width, canvas.height);
  }

  /** Create from raw ImageData (e.g. from a FileReader or OffscreenCanvas). */
  static fromImageData(imageData: ImageData): ImageRasterSource {
    return new ImageRasterSource(
      imageData.data,
      imageData.width,
      imageData.height,
    );
  }

  /** Create from Uint8ClampedArray + dimensions directly. */
  static fromRaw(
    data: Uint8ClampedArray,
    width: number,
    height: number,
  ): ImageRasterSource {
    if (data.length !== width * height * 4) {
      throw new Error(
        `data length ${data.length} != ${width}×${height}×4`,
      );
    }
    return new ImageRasterSource(data, width, height);
  }

  sample(x: number, y: number): number {
    const [r, g, b] = this.sampleColor(x, y);
    // BT.601 luma
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  sampleColor(x: number, y: number): [number, number, number] {
    const w = this.width;
    const h = this.height;

    // Clamp
    const cx = Math.max(0, Math.min(x, w - 1));
    const cy = Math.max(0, Math.min(y, h - 1));

    const ix = Math.floor(cx);
    const iy = Math.floor(cy);
    const fx = cx - ix;
    const fy = cy - iy;

    const x1 = Math.min(ix + 1, w - 1);
    const y1 = Math.min(iy + 1, h - 1);

    const d = this._data;
    const idx = (yy: number, xx: number) => (yy * w + xx) * 4;

    const i00 = idx(iy, ix);
    const i10 = idx(iy, x1);
    const i01 = idx(y1, ix);
    const i11 = idx(y1, x1);

    // Bilinear interpolation per channel
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const sampleChannel = (off: number) => {
      const v00 = d[i00 + off] / 255;
      const v10 = d[i10 + off] / 255;
      const v01 = d[i01 + off] / 255;
      const v11 = d[i11 + off] / 255;
      const top = lerp(v00, v10, fx);
      const bot = lerp(v01, v11, fx);
      return lerp(top, bot, fy);
    };

    return [sampleChannel(0), sampleChannel(1), sampleChannel(2)];
  }
}
