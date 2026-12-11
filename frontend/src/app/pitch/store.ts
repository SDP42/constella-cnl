import { create } from 'zustand'

/** The chapters of the pitch (mirrors SceneKey in script.ts, kept here so this store stays tiny). */
export type Chapter = 'intro' | 's1' | 's2' | 's3' | 'proof'

/**
 * Pitch mode. Kept tiny (and out of the player chunk) so the app only loads the player when it runs.
 * `scenes` null plays everything; a list plays only those chapters, in story order.
 */
export const usePitch = create<{
  on: boolean
  picking: boolean
  scenes: Chapter[] | null
  start: (scenes?: Chapter[] | null) => void
  pick: () => void
  closePick: () => void
  stop: () => void
}>()((set) => ({
  on: false,
  picking: false,
  scenes: null,
  start: (scenes = null) => set({ on: true, picking: false, scenes: scenes && scenes.length ? scenes : null }),
  pick: () => set({ picking: true }),
  closePick: () => set({ picking: false }),
  stop: () => set({ on: false, scenes: null }),
}))
