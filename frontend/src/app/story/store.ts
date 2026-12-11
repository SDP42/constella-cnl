import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** Story mode state. Kept tiny (and out of the story player chunk) so App can decide whether to load the player at all. */
type StoryState = {
  story: string | null
  beat: number
  ctx: Record<string, any>
  results: Record<number, { headline: string; detail?: string; facts?: [string, string][] } | { error: string }>
  start: (story: string) => void
  set: (p: Partial<Pick<StoryState, 'beat' | 'ctx' | 'results'>>) => void
  stop: () => void
}

export const useStory = create<StoryState>()(
  persist(
    (set) => ({
      story: null, beat: 0, ctx: {}, results: {},
      start: (story) => set({ story, beat: 0, ctx: {}, results: {} }),
      set: (p) => set(p),
      stop: () => set({ story: null, beat: 0, ctx: {}, results: {} }),
    }),
    { name: 'constella-story', storage: createJSONStorage(() => sessionStorage) },
  ),
)
