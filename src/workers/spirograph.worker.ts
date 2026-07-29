import { computeSpirographRaw, type SpirographParams } from "../engine/synthesis/spirograph_raw";

onmessage = (e: MessageEvent<{ id: number; params: SpirographParams }>) => {
  const { id, params } = e.data;
  const points = computeSpirographRaw(params);
  postMessage({ id, points: points.buffer }, { transfer: [points.buffer] });
};
