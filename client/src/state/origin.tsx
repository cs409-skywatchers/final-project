import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Place } from '../api/geocode'

export const CHAMPAIGN: Place = { label: 'Champaign', lat: 40.1164, lng: -88.2434 }

const Ctx = createContext<{ origin: Place; setOrigin: (p: Place) => void }>({ origin: CHAMPAIGN, setOrigin: () => {} })
export const useOrigin = () => useContext(Ctx)

/**
 * The starting point distances are measured from. It starts at the person's location when they allow it (the map then
 * flies there), and stays at Champaign when they refuse or the browser cannot tell. A place the person picks before
 * the browser answers wins over the late answer.
 */
export function OriginProvider({ children }: { children: ReactNode }) {
  const [origin, setPlace] = useState(CHAMPAIGN)
  const picked = useRef(false)
  const setOrigin = useCallback((p: Place) => { picked.current = true; setPlace(p) }, [])
  useEffect(() => {
    if (!navigator.geolocation) return
    let live = true
    navigator.geolocation.getCurrentPosition(
      (p) => { if (live && !picked.current) setPlace({ label: 'your location', lat: p.coords.latitude, lng: p.coords.longitude }) },
      () => {}, // refused, unavailable or timed out: Champaign stays
      { maximumAge: 10 * 60_000, timeout: 15_000 },
    )
    return () => { live = false }
  }, [])
  return <Ctx.Provider value={{ origin, setOrigin }}>{children}</Ctx.Provider>
}
