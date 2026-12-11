import { create } from 'zustand'

/** Pitch mode on/off. Kept tiny (and out of the player chunk) so App only loads the player when it runs. */
export const usePitch = create<{ on: boolean; from: number; start: (from?: number) => void; stop: () => void }>()((set) => ({
  on: false,
  from: 0,
  start: (from = 0) => set({ on: true, from }),
  stop: () => set({ on: false, from: 0 }),
}))
