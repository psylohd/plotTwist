import { debouncedStorage } from "./storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DocumentConfig, Orientation } from "../types/document";
import { PLOTTER_PRESETS, effectiveDimensions } from "../types/document";

interface DocumentStore {
  config: DocumentConfig;
  zoom: number;
  rotation: number;

  setPreset: (name: string) => void;
  setCustomSize: (width: number, height: number) => void;
  setOrientation: (o: Orientation) => void;
  setPenTipWidth: (mm: number) => void;
  setZoom: (z: number) => void;
  setRotation: (deg: number) => void;
  reset: () => void;
}

function defaultConfig(): DocumentConfig {
  return {
    preset: "A4",
    width: 210,
    height: 297,
    orientation: "portrait",
    penTipWidth: 0.5,
  };
}

export const useDocumentStore = create<DocumentStore>()(
  persist(
    (set) => ({
      config: defaultConfig(),
      zoom: 1,
      rotation: 0,

      setPreset: (name) =>
        set((s) => {
          const preset = PLOTTER_PRESETS.find((p) => p.name === name);
          if (!preset) return s;
          return {
            config: {
              ...s.config,
              preset: name,
              width: preset.width,
              height: preset.height,
            },
          };
        }),

      setCustomSize: (w, h) =>
        set((s) => ({
          config: { ...s.config, preset: "custom", width: w, height: h },
        })),

      setOrientation: (o) =>
        set((s) => ({ config: { ...s.config, orientation: o } })),

      setPenTipWidth: (mm) =>
        set((s) => ({ config: { ...s.config, penTipWidth: mm } })),

      setZoom: (z) => set({ zoom: Math.max(0.1, Math.min(20, z)) }),
      setRotation: (deg) => set({ rotation: deg }),

      reset: () => {
        set({ config: defaultConfig(), zoom: 1, rotation: 0 });
        useDocumentStore.persist.clearStorage();
      },
    }),
    { name: "plottwist-document", storage: debouncedStorage() },
  ),
);
