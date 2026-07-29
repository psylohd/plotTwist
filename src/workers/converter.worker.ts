import { generateWave, type WaveParams } from "../engine/convert/wave";
import { generateSketchy, type SketchyParams } from "../engine/convert/sketchy";
import { generateCrossed, type CrossedParams } from "../engine/convert/crossed";
import { generateSpiral, type SpiralParams } from "../engine/convert/spiral";
import { generateWaveSpiral, type WaveSpiralParams } from "../engine/convert/wave_spiral";
import { ImageRasterSource } from "../engine/raster/source";

type ConvertTool = "wave" | "sketchy" | "crossed" | "spiral" | "wave_spiral";

type ConvertParams = WaveParams | SketchyParams | CrossedParams | SpiralParams | WaveSpiralParams;

interface WorkerRequest {
  id: number;
  tool: ConvertTool;
  params: ConvertParams;
  width: number;
  height: number;
  /** RGBA pixel data, transferred. */
  imageData: ArrayBuffer;
}

interface PathResult {
  segments: ArrayBuffer;
  closed: boolean;
}

onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, tool, params, width, height, imageData } = e.data;
  const pixels = new Uint8ClampedArray(imageData);
  const source = ImageRasterSource.fromRaw(pixels, width, height);

  let paths: { segments: Float64Array; closed: boolean }[];
  if (tool === "wave") paths = generateWave(source, params as WaveParams);
  else if (tool === "sketchy") paths = generateSketchy(source, params as SketchyParams);
  else if (tool === "crossed") paths = generateCrossed(source, params as CrossedParams);
  else if (tool === "spiral") paths = generateSpiral(source, params as SpiralParams);
  else paths = generateWaveSpiral(source, params as WaveSpiralParams);

  const results: PathResult[] = paths.map((p) => ({
    segments: p.segments.buffer as ArrayBuffer,
    closed: p.closed,
  }));

  postMessage({ id, paths: results }, { transfer: results.map((r) => r.segments) });
};
