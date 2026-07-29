import { useCallback, useEffect, useRef } from "react";
import type { SpirographParams } from "../engine/synthesis/spirograph_raw";

export function useSpirographWorker() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<number, (points: Float64Array) => void>>(new Map());
  const idRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(
      new URL("../workers/spirograph.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e: MessageEvent<{ id: number; points: ArrayBuffer }>) => {
      const resolve = pendingRef.current.get(e.data.id);
      if (resolve) {
        pendingRef.current.delete(e.data.id);
        resolve(new Float64Array(e.data.points));
      }
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, []);

  const generate = useCallback(
    (params: SpirographParams): Promise<Float64Array> => {
      const id = ++idRef.current;
      const { promise, resolve } = Promise.withResolvers<Float64Array>();
      pendingRef.current.set(id, resolve);
      workerRef.current!.postMessage({ id, params });
      return promise;
    },
    [],
  );

  return { generate };
}
