import { create } from "zustand";

export const useGameStore = create((set) => ({
  customization: {
    character: "explorer",
    sled: "racing",
    color: "#55c7f7",
    outfit: "Aurora suit",
    accessories: [],
  },
  activeRoom: null,
  ready: false,
  setCustomization: (values) => set((state) => ({
    customization: { ...state.customization, ...values },
  })),
  setActiveRoom: (room) => set({ activeRoom: room }),
  setReady: (ready) => set({ ready }),
}));
