import { useCallback, useEffect, useRef } from "react";
import type { RasterItem } from "../types/canvas";

type ConvertTool = "wave" | "sketchy" | "crossed" | "spiral" | "wave_spiral";

export interface PathResult {
  segments: Float64Array;
  closed: boolean;
}

interface WorkerResponse {
  id: number;
  paths: Array<{ segments: ArrayBuffer; closed: boolean }>;
}

export function useConverterWorker() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<number, (paths: PathResult[]) => void>>(new Map());
  const idRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(
      new URL("../workers/converter.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const resolve = pendingRef.current.get(e.data.id);
      if (resolve) {
        pendingRef.current.delete(e.data.id);
        const paths = e.data.paths.map((p) => ({
          segments: new Float64Array(p.segments),
          closed: p.closed,
        }));
        resolve(paths);
      }
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, []);

  /**
   * Extract pixel data from a raster item and run a converter in the worker.
   * Returns PathResult[] (raw path data, not yet positioned).
   */
  const convert = useCallback(
    (
      raster: RasterItem,
      tool: ConvertTool,
      params: Record<string, unknown>,
    ): Promise<PathResult[]> => {
      // Extract pixel data on the main thread (canvas API).
      const canvas = document.createElement("canvas");
      canvas.width = raster.image.width;
      canvas.height = raster.image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(raster.image, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      const id = ++idRef.current;
      const { promise, resolve } = Promise.withResolvers<PathResult[]>();
      pendingRef.current.set(id, resolve);

      workerRef.current!.postMessage(
        {
          id,
          tool,
          params,
          width: imageData.width,
          height: imageData.height,
          imageData: imageData.data.buffer,
        },
        { transfer: [imageData.data.buffer] },
      );
      return promise;
    },
    [],
  );

  return { convert };
}
