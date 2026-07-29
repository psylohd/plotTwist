export type Orientation = "portrait" | "landscape";

export interface PlotterPreset {
  name: string;
  width: number; // mm
  height: number; // mm
}

export const PLOTTER_PRESETS: PlotterPreset[] = [
  { name: "A4", width: 210, height: 297 },
  { name: "A3", width: 297, height: 420 },
  { name: "A2", width: 420, height: 594 },
  { name: "US Letter", width: 215.9, height: 279.4 },
  { name: "US Tabloid", width: 279.4, height: 431.8 },
];

export interface DocumentConfig {
  preset: string; // "A4" | "A3" | "custom"
  width: number; // mm
  height: number; // mm
  orientation: Orientation;
  penTipWidth: number; // mm
}

export function effectiveDimensions(
  config: DocumentConfig,
): { width: number; height: number } {
  const w = config.orientation === "landscape" ? config.height : config.width;
  const h = config.orientation === "landscape" ? config.width : config.height;
  return { width: w, height: h };
}

export function minFeatureSize(config: DocumentConfig): number {
  return config.penTipWidth * 2;
}
