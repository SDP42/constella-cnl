import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { login } from '@/lib/api'
import { homeFor } from '@/lib/auth'

/** Hop to another seat without going back to the landing page. Clears cached data so the new seat sees only its own. */
export function useSwitchSeat() {
  const qc = useQueryClient()
  const nav = useNavigate()
  return async (key: string, to?: string) => {
    try {
      const u = await login(key)
      qc.clear()
      sessionStorage.setItem('constella-brief-dismissed', '1')
      const dest = u.role === 'partner' ? '/app/partner' : to ?? homeFor(u.role)
      nav(dest)
      toast.success(`Now in ${u.name}'s seat`, { description: u.persona?.title })
    } catch (e: any) {
      toast.error(e.message ?? 'Could not switch seat')
    }
  }
}
