import type { RasterSource } from "./raster/source";
import type { ConverterFn, PathData, PostOptions } from "./types";
import { simplifyPaths } from "./post/simplify";

/**
 * End-to-end pipeline: raster source → converter → post-processing.
 *
 * Returns PathData arrays ready to be wrapped in renderer items.
 */
export function runPipeline<P>(
  source: RasterSource,
  converter: ConverterFn<P>,
  params: P,
  post?: PostOptions,
): PathData[] {
  const paths = converter(source, params);

  if (post?.simplifyEpsilon != null && post.simplifyEpsilon > 0) {
    simplifyPaths(paths, post.simplifyEpsilon);
  }

  return paths;
}
