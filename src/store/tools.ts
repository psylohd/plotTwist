import { create } from "zustand";

export type ToolMode = "select" | "pan";

interface ToolsStore {
  toolMode: ToolMode;
  setToolMode: (mode: ToolMode) => void;
}

export const useToolsStore = create<ToolsStore>((set) => ({
  toolMode: "select",
  setToolMode: (mode) => set({ toolMode: mode }),
}));
