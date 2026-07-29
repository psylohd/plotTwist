import { create } from "zustand";

interface SelectionStore {
  selectedLayerId: string | null;
  select: (id: string | null) => void;
}

export const useSelectionStore = create<SelectionStore>((set) => ({
  selectedLayerId: null,
  select: (id) => set({ selectedLayerId: id }),
}));
