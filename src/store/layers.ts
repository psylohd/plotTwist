import type { SpirographParams, Wheel } from "../engine/synthesis/spirograph";
import type { TopographyParams } from "../engine/synthesis/topography";
import type { WaveParams } from "../engine/convert/wave";
import type { SketchyParams } from "../engine/convert/sketchy";
import type { CrossedParams } from "../engine/convert/crossed";
import type { SpiralParams } from "../engine/convert/spiral";
import type { WaveSpiralParams } from "../engine/convert/wave_spiral";
import { generateSpirograph, normalizeSpirographParams } from "../engine/synthesis/spirograph";
import { generateTopography } from "../engine/synthesis/topography";
import { generateWave } from "../engine/convert/wave";
import { generateSketchy } from "../engine/convert/sketchy";
import { generateCrossed } from "../engine/convert/crossed";
import { generateSpiral } from "../engine/convert/spiral";
import { generateWaveSpiral } from "../engine/convert/wave_spiral";
import { ImageRasterSource } from "../engine/raster/source";
import type { CanvasItem, PathItem, RasterItem, GroupItem } from "../types/canvas";
import { useSelectionStore } from "./selection";
import { useDocumentStore } from "./document";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { pushHistory } from "./history";
import { debouncedStorage } from "./storage";

const PX_PER_MM = 3.78;

export interface Layer {
  id: string;
  name: string;
  tool: string;
  visible: boolean;
  locked: boolean;
  createdAt: number;
  params?: Record<string, unknown>;
  /** When set, this layer is a child of another layer (hidden from layer list). */
  parentId?: string;
}

interface LayersStore {
  layers: Layer[];
  addLayer: (name: string, tool: string, items: CanvasItem[], params?: Record<string, unknown>) => string;
  removeLayer: (id: string) => void;
  removeAllLayers: () => void;
  toggleVisible: (id: string) => void;
  toggleLocked: (id: string) => void;
  updateLayerParams: (id: string, params: Record<string, unknown>) => void;
  updateLayerMeta: (id: string, meta: Partial<Pick<Layer, "name" | "tool" | "params">>) => void;
  replaceLayerItems: (id: string, items: CanvasItem[]) => void;
  reorder: (from: number, to: number) => void;
  setParentId: (id: string, parentId: string | null) => void;
}

let nextId = 1;
function uid(): string { return `layer-${nextId++}-${Date.now().toString(36)}`; }

const layerItemMap = new Map<string, CanvasItem[]>();

export function restoreSnapshot(layers: Layer[], items: Map<string, CanvasItem[]>) {
  layerItemMap.clear();
  for (const [id, its] of items) layerItemMap.set(id, its);
  useLayersStore.setState({ layers });
}

export function getLayerItems(id: string): CanvasItem[] {
  return layerItemMap.get(id) || [];
}

/** Internal: used by history undo/redo to snapshot item state. */
export function getLayerItemMap(): Map<string, CanvasItem[]> {
  return layerItemMap;
}
export function findLayerId(item: CanvasItem): string | null {
  return item?.layerId ?? null;
}

// ---- Item factory helpers ----

let itemIdCounter = 0;
function itemId(): string { return `item-${++itemIdCounter}`; }

export function makePathItem(
  layerId: string,
  segments: Float64Array,
  closed: boolean,
  strokeColor: string,
  strokeWidth: number,
  overrides?: Partial<PathItem>,
): PathItem {
  return {
    id: itemId(),
    type: "path",
    layerId,
    visible: true,
    x: 0, y: 0,
    scaleX: 1, scaleY: 1,
    rotation: 0,
    segments,
    closed,
    strokeColor,
    strokeWidth,
    opacity: 1,
    ...overrides,
  };
}

export function makeRasterItem(
  layerId: string,
  image: HTMLImageElement,
  overrides?: Partial<RasterItem>,
): RasterItem {
  return {
    id: itemId(),
    type: "raster",
    layerId,
    visible: true,
    x: 0, y: 0,
    scaleX: 1, scaleY: 1,
    rotation: 0,
    image,
    opacity: 0.7,
    ...overrides,
  };
}

export function makeGroupItem(
  layerId: string,
  children: CanvasItem[],
  overrides?: Partial<GroupItem>,
): GroupItem {
  return {
    id: itemId(),
    type: "group",
    layerId,
    visible: true,
    x: 0, y: 0,
    scaleX: 1, scaleY: 1,
    rotation: 0,
    children,
    matrix: new Float64Array([1, 0, 0, 1, 0, 0]),
    ...overrides,
  };
}

// ---- Restore persisted layers ----

export function restoreImportLayers(): void {
  const config = useDocumentStore.getState().config;
  const docW = (config.orientation === "landscape" ? config.height : config.width) * PX_PER_MM;
  const docH = (config.orientation === "landscape" ? config.width : config.height) * PX_PER_MM;

  const { layers } = useLayersStore.getState();

  for (const layer of layers) {
    if (layer.tool !== "import" || !layer.params?.imageData) continue;
    if (layerItemMap.has(layer.id)) continue;

    const dataUrl = layer.params.imageData as string;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        (docW * 0.8) / img.width,
        (docH * 0.8) / img.height,
      );
      const raster = makeRasterItem(layer.id, img, {
        x: docW / 2,
        y: docH / 2,
        scaleX: scale,
        scaleY: scale,
      });
      layerItemMap.set(layer.id, [raster]);
    };
    img.src = dataUrl;
  }
}

export function restoreSynthesisLayers(): void {
  const { layers } = useLayersStore.getState();
  const config = useDocumentStore.getState().config;

  const dims = {
    width: config.orientation === "landscape" ? config.height : config.width,
    height: config.orientation === "landscape" ? config.width : config.height,
  };

  for (const layer of layers) {
    if (layerItemMap.has(layer.id)) continue;
    if (!layer.params) continue;

    try {
      if (layer.tool === "spirograph") {
        const norm = normalizeSpirographParams(layer.params as Record<string, unknown>);
        const data = generateSpirograph(norm);
        const path = makePathItem(layer.id, data.segments, data.closed, "#000000", 1, {
          scaleX: layer.params._sx as number ?? 1,
          scaleY: layer.params._sy as number ?? 1,
          rotation: layer.params._rot as number ?? 0,
          x: (layer.params._px as number) ?? (dims.width / 2) * PX_PER_MM,
          y: (layer.params._py as number) ?? (dims.height / 2) * PX_PER_MM,
        });
        layerItemMap.set(layer.id, [path]);
      } else if (layer.tool === "topography") {
        const paths = generateTopography(
          layer.params as unknown as TopographyParams,
          dims.width,
          dims.height,
        );
        const items = paths.map((data) =>
          makePathItem(layer.id, data.segments, data.closed, "#000000", 0.5, {
            opacity: 0.2 + 0.6 * (1 / paths.length), // rough per-level alpha
          }),
        );
        layerItemMap.set(layer.id, items);
      }
    } catch {
      // Skip failed restores
    }
  }
}

export function restoreConvertLayers(): void {
  const { layers } = useLayersStore.getState();
  const config = useDocumentStore.getState().config;
  const docPxW = (config.orientation === "landscape" ? config.height : config.width) * PX_PER_MM;
  const docPxH = (config.orientation === "landscape" ? config.width : config.height) * PX_PER_MM;

  for (const layer of layers) {
    if (layerItemMap.has(layer.id)) continue;
    if (!layer.params) continue;

    try {
      if (layer.tool === "wave") {
        const p = layer.params as Record<string, unknown>;
        const dataUrl = p._imageData as string | undefined;
        if (!dataUrl) continue;
        const wp = p as unknown as WaveParams;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(
            (docPxW * 0.8) / img.width,
            (docPxH * 0.8) / img.height,
          );
          // Generate paths
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const source = ImageRasterSource.fromImageData(imageData);
          const pathData = generateWave(source, wp);

          const hw = img.width / 2;
          const hh = img.height / 2;
          const sw = PX_PER_MM * (config.penTipWidth);
          const cx = docPxW / 2;
          const cy = docPxH / 2;
          const overlayPaths = pathData.map((data) => {
            const out = new Float64Array(data.segments.length);
            for (let i = 0; i < data.segments.length; i += 2) {
              out[i] = data.segments[i] - hw;
              out[i + 1] = data.segments[i + 1] - hh;
            }
            return makePathItem(layer.id, out, data.closed, "#000000", sw, {
              x: cx,
              y: cy,
              scaleX: scale,
              scaleY: scale,
            });
          });

          const hiddenRaster = makeRasterItem(layer.id, img, {
            x: cx,
            y: cy,
            scaleX: scale,
            scaleY: scale,
            visible: false,
            opacity: 0.7,
          });

          layerItemMap.set(layer.id, [hiddenRaster, ...overlayPaths]);
        };
        img.src = dataUrl;
      }
      else if (layer.tool === "sketchy") {
        const p = layer.params as Record<string, unknown>;
        const dataUrl = p._imageData as string | undefined;
        if (!dataUrl) continue;
        const sp = p as unknown as SketchyParams;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min((docPxW * 0.8) / img.width, (docPxH * 0.8) / img.height);
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const source = ImageRasterSource.fromImageData(imageData);
          const pathData = generateSketchy(source, sp);
          const hw = img.width / 2, hh = img.height / 2;
          const sw = PX_PER_MM * (config.penTipWidth);
          const cx = docPxW / 2, cy = docPxH / 2;
          const paths = pathData.map((data) => {
            const out = new Float64Array(data.segments.length);
            for (let i = 0; i < data.segments.length; i += 2) {
              out[i] = data.segments[i] - hw;
              out[i + 1] = data.segments[i + 1] - hh;
            }
            return makePathItem(layer.id, out, data.closed, "#000000", sw, { x: cx, y: cy, scaleX: scale, scaleY: scale });
          });
          const hiddenRaster = makeRasterItem(layer.id, img, { x: cx, y: cy, scaleX: scale, scaleY: scale, visible: false, opacity: 0.7 });
          layerItemMap.set(layer.id, [hiddenRaster, ...paths]);
        };
        img.src = dataUrl;
      }
      else if (layer.tool === "crossed") {
        const p = layer.params as Record<string, unknown>;
        const dataUrl = p._imageData as string | undefined;
        if (!dataUrl) continue;
        const cp = p as unknown as CrossedParams;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min((docPxW * 0.8) / img.width, (docPxH * 0.8) / img.height);
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const source = ImageRasterSource.fromImageData(imageData);
          const pathData = generateCrossed(source, cp);
          const hw = img.width / 2, hh = img.height / 2;
          const sw = PX_PER_MM * (config.penTipWidth);
          const cx = docPxW / 2, cy = docPxH / 2;
          const paths = pathData.map((data) => {
            const out = new Float64Array(data.segments.length);
            for (let i = 0; i < data.segments.length; i += 2) {
              out[i] = data.segments[i] - hw;
              out[i + 1] = data.segments[i + 1] - hh;
            }
            return makePathItem(layer.id, out, data.closed, "#000000", sw, { x: cx, y: cy, scaleX: scale, scaleY: scale });
          });
          const hiddenRaster = makeRasterItem(layer.id, img, { x: cx, y: cy, scaleX: scale, scaleY: scale, visible: false, opacity: 0.7 });
          layerItemMap.set(layer.id, [hiddenRaster, ...paths]);
        };
        img.src = dataUrl;
      }
      else if (layer.tool === "spiral") {
        const p = layer.params as Record<string, unknown>;
        const dataUrl = p._imageData as string | undefined;
        if (!dataUrl) continue;
        const rp = p as unknown as SpiralParams;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min((docPxW * 0.8) / img.width, (docPxH * 0.8) / img.height);
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const source = ImageRasterSource.fromImageData(imageData);
          const pathData = generateSpiral(source, rp);
          const hw = img.width / 2, hh = img.height / 2;
          const sw = PX_PER_MM * (config.penTipWidth);
          const cx = docPxW / 2, cy = docPxH / 2;
          const paths = pathData.map((data) => {
            const out = new Float64Array(data.segments.length);
            for (let i = 0; i < data.segments.length; i += 2) {
              out[i] = data.segments[i] - hw;
              out[i + 1] = data.segments[i + 1] - hh;
            }
            return makePathItem(layer.id, out, data.closed, "#000000", sw, { x: cx, y: cy, scaleX: scale, scaleY: scale });
          });
          const hiddenRaster = makeRasterItem(layer.id, img, { x: cx, y: cy, scaleX: scale, scaleY: scale, visible: false, opacity: 0.7 });
          layerItemMap.set(layer.id, [hiddenRaster, ...paths]);
        };
        img.src = dataUrl;
      }

      else if (layer.tool === "wave_spiral") {
        const p = layer.params as Record<string, unknown>;
        const dataUrl = p._imageData as string | undefined;
        if (!dataUrl) continue;
        const wsp = p as unknown as WaveSpiralParams;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min((docPxW * 0.8) / img.width, (docPxH * 0.8) / img.height);
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const source = ImageRasterSource.fromImageData(imageData);
          const pathData = generateWaveSpiral(source, wsp);
          const hw = img.width / 2, hh = img.height / 2;
          const sw = PX_PER_MM * (config.penTipWidth);
          const cx = docPxW / 2, cy = docPxH / 2;
          const paths = pathData.map((data) => {
            const out = new Float64Array(data.segments.length);
            for (let i = 0; i < data.segments.length; i += 2) {
              out[i] = data.segments[i] - hw;
              out[i + 1] = data.segments[i + 1] - hh;
            }
            return makePathItem(layer.id, out, data.closed, "#000000", sw, { x: cx, y: cy, scaleX: scale, scaleY: scale });
          });
          const hiddenRaster = makeRasterItem(layer.id, img, { x: cx, y: cy, scaleX: scale, scaleY: scale, visible: false, opacity: 0.7 });
          layerItemMap.set(layer.id, [hiddenRaster, ...paths]);
        };
        img.src = dataUrl;
      }
    } catch {
      // Skip failed restores
    }
  }
}

// ---- Store ----

export const useLayersStore = create<LayersStore>()(
  persist(
    (set, get) => ({
      layers: [],

      addLayer: (name, tool, items, params) => {
        pushHistory(get().layers, layerItemMap);
        const id = uid();
        for (const item of items) item.layerId = id;
        layerItemMap.set(id, [...items]);
        set((s) => ({
          layers: [{ id, name, tool, visible: true, locked: false, createdAt: Date.now(), params }, ...s.layers],
        }));
        return id;
      },
      removeLayer: (id) => {
        pushHistory(get().layers, layerItemMap);
        layerItemMap.delete(id);
        set((s) => ({ layers: s.layers.filter((l) => l.id !== id) }));
        if (useSelectionStore.getState().selectedLayerId === id) {
          useSelectionStore.getState().select(null);
        }
      },

      removeAllLayers: () => {
        pushHistory(get().layers, layerItemMap);
        layerItemMap.clear();
        set({ layers: [] });
        useSelectionStore.getState().select(null);
      },

      toggleVisible: (id) =>
        set((s) => ({
          layers: s.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
        })),

      toggleLocked: (id) =>
        set((s) => ({
          layers: s.layers.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)),
        })),

      updateLayerParams: (id, params) =>
        set((s) => ({
          layers: s.layers.map((l) => (l.id === id ? { ...l, params } : l)),
        })),

      updateLayerMeta: (id, meta) =>
        set((s) => ({
          layers: s.layers.map((l) => (l.id === id ? { ...l, ...meta } : l)),
        })),
      replaceLayerItems: (id, items) => {
        pushHistory(get().layers, layerItemMap);
        for (const item of items) item.layerId = id;
        layerItemMap.set(id, [...items]);
      },

      reorder: (from, to) =>
        set((s) => {
          const next = [...s.layers];
          const [moved] = next.splice(from, 1);
          next.splice(to, 0, moved);
          return { layers: next };
        }),

      setParentId: (id, parentId) =>
        set((s) => ({
          layers: s.layers.map((l) => (l.id === id ? { ...l, parentId: parentId ?? undefined } : l)),
        })),
    }),
    {
      name: "plottwist-layers",
      partialize: (state) => ({ layers: state.layers }),
      storage: debouncedStorage(),
    },
  ),
);
