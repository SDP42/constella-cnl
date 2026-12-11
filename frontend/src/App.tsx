import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { Toaster } from 'sonner'
import Landing from '@/pages/Landing'
import { useStory } from '@/app/story/store'
import { usePitch } from '@/app/pitch/store'

const AppRoutes = lazy(() => import('@/app/AppRoutes'))
const Proposal = lazy(() => import('@/pages/Proposal'))
const StoryPlayer = lazy(() => import('@/app/story/StoryPlayer'))
const PitchPlayer = lazy(() => import('@/app/pitch/PitchPlayer'))
const PitchChooser = lazy(() => import('@/app/pitch/PitchChooser'))

function Story() {
  const on = useStory((s) => !!s.story)
  return on ? <Suspense fallback={null}><StoryPlayer /></Suspense> : null
}

function Pitch() {
  const on = usePitch((s) => s.on)
  const picking = usePitch((s) => s.picking)
  return <Suspense fallback={null}>{on && <PitchPlayer />}{picking && !on && <PitchChooser />}</Suspense>
}

const qc = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } })

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-sky"><span className="caps flex items-center gap-2"><span className="size-2 animate-ping rounded-full bg-polaris" />Assembling…</span></div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/app/*" element={<AppRoutes />} />
            <Route path="/p/:token" element={<Proposal />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <Story />
        <Pitch />
      </BrowserRouter>
      <Toaster position="bottom-right" toastOptions={{ className: "pane !rounded-2xl !font-sans" }} />
    </QueryClientProvider>
    </MotionConfig>
  )
}
