import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { getMe, getToken, listSaved, saveSpot, setToken, unsaveSpot, type AuthResponse, type Member } from '../api'
import { USE_MOCKS } from '../api/config'
import { useParamUpdater } from '../lib/useParamUpdater'

interface Gate { reason: string; after: () => void }

interface Session {
  member: Member | null
  saved: Set<string>
  /** Changes when the Member logs in or out or posts, so lists that depend on it reload. */
  version: number
  /** Makes pages that show Reviews or Field updates load them again. */
  refresh: () => void
  gateReason: string | null
  toast: string | null
  notify: (message: string) => void
  /** Runs `after` now for a Member; otherwise opens the Log in modal with the reason and runs it after login. */
  requireLogin: (reason: string, after: () => void) => void
  completeLogin: (auth: AuthResponse) => Promise<void>
  closeModal: () => void
  /** Forgets the Member on this device; `message` replaces the "Logged out" toast (e.g. after deleting the account). */
  logout: (message?: string) => void
  /** Shows the Member's new details (after they change their username) everywhere at once. */
  updateMember: (m: Member) => void
  toggleSave: (spotId: string) => void
  resetDemoData: () => Promise<void>
}

const Ctx = createContext<Session | null>(null)
export function useSession() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession needs a SessionProvider')
  return s
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { params, patch } = useParamUpdater()
  const navigate = useNavigate()
  const [member, setMember] = useState<Member | null>(null)
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [version, setVersion] = useState(0)
  const [gate, setGate] = useState<Gate | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number>(undefined)

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  // A stored token restores the session after a reload.
  useEffect(() => {
    if (!getToken()) return
    Promise.all([getMe(), listSaved()])
      .then(([m, s]) => {
        setMember(m)
        setSaved(new Set(s.spotIds))
        setVersion((v) => v + 1)
      })
      .catch(() => setToken(null))
  }, [])

  const setModal = useCallback((modal: string | null) => patch({ modal }), [patch])
  // What a Guest asked for runs once the Log in modal has left the URL, so it sees the final params.
  const [pending, setPending] = useState<(() => void) | null>(null)
  useEffect(() => {
    if (pending && !params.get('modal')) { setPending(null); pending() }
  }, [pending, params])
  // "edit" names the post an edit dialog opened on; it closes with the dialog.
  const closeModal = useCallback(() => { setGate(null); patch({ modal: null, edit: null }) }, [patch])

  const setSavedState = (id: string, on: boolean) =>
    setSaved((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })

  const persistSave = useCallback(async (id: string, on: boolean) => {
    setSavedState(id, on)
    try {
      await (on ? saveSpot(id) : unsaveSpot(id))
      if (on) notify('Saved to your list')
    } catch {
      setSavedState(id, !on)
      notify('Could not update your saved spots')
    }
  }, [notify])

  const requireLogin = useCallback((reason: string, after: () => void) => {
    if (getToken()) return after()
    setGate({ reason, after })
    setModal('login')
  }, [setModal])

  const completeLogin = useCallback(async ({ token, member: m }: AuthResponse) => {
    setToken(token)
    setMember(m)
    setSaved(new Set((await listSaved()).spotIds))
    setVersion((v) => v + 1)
    notify("You're logged in")
    const after = gate?.after
    closeModal()
    if (after) setPending(() => after)
  }, [gate, notify, closeModal])

  const logout = useCallback((message = 'Logged out') => {
    setToken(null)
    setMember(null)
    setSaved(new Set())
    setVersion((v) => v + 1)
    notify(message)
  }, [notify])

  const toggleSave = useCallback((id: string) => {
    requireLogin('Log in to save spots to your list.', () => persistSave(id, !saved.has(id)))
  }, [requireLogin, persistSave, saved])

  const resetDemoData = useCallback(async () => {
    if (USE_MOCKS) (await import('../mocks/db')).resetDemoData()
    setMember(null)
    setSaved(new Set())
    setVersion((v) => v + 1)
    navigate('/')
    notify('Demo data reset')
  }, [navigate, notify])

  return (
    <Ctx.Provider value={{ member, saved, version, refresh: () => setVersion((v) => v + 1), gateReason: gate?.reason ?? null, toast, notify, requireLogin, completeLogin, closeModal, logout, updateMember: setMember, toggleSave, resetDemoData }}>
      {children}
    </Ctx.Provider>
  )
}
