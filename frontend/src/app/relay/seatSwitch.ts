import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { homeFor, useAuth } from '@/lib/auth'
import { seat, type SeatKey } from './engine'

/**
 * Hop to another seat without going back to the landing page. Reuses the relay's cached seat token, so a story that
 * visits the same seat ten times signs in once (the API allows 12 sign-ins a minute). Clears cached data so the new
 * seat only ever sees its own.
 */
export function useSwitchSeat() {
  const qc = useQueryClient()
  const nav = useNavigate()
  return async (key: string, to?: string, opts: { quiet?: boolean } = {}) => {
    try {
      const cur = useAuth.getState().user
      const s = await seat(key as SeatKey)
      const u = s.user
      const dest = u.role === 'partner' && !(to ?? '').startsWith('/p/') ? '/app/partner' : to ?? homeFor(u.role)
      sessionStorage.setItem('constella-brief-dismissed', '1')
      if (cur?.sub !== u.sub) {
        useAuth.getState().setSession(s.token, u)
        qc.clear()
      }
      // a public page lives outside the app routes, where the role redirect would race a client-side navigation:
      // load it as a page instead (session and story state live in sessionStorage, so both survive)
      if (dest.startsWith('/p/')) location.assign(dest)
      else nav(dest)
      if (!opts.quiet && cur?.sub !== u.sub) toast.success(`Now in ${u.name}'s seat`, { description: u.persona?.title })
      return u
    } catch (e: any) {
      toast.error(e.message ?? 'Could not switch seat')
    }
  }
}
