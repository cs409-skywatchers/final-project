import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Place } from '../api/geocode'

export const CHAMPAIGN: Place = { label: 'Champaign', lat: 40.1164, lng: -88.2434 }

/** Where the person is right now, and how sure the browser is (metres). */
export interface Here { lat: number; lng: number; accuracy: number; /** when the fix was taken (ms) */ at: number }

interface OriginState {
  origin: Place
  setOrigin: (p: Place) => void
  /** The person's live location while they allow it, for the map's "you are here" dot; null otherwise. */
  here: Here | null
  /** A fresh fix from "Use my location": shows the dot and keeps it following the person. */
  setHere: (p: GeolocationPosition) => void
}

const Ctx = createContext<OriginState>({ origin: CHAMPAIGN, setOrigin: () => {}, here: null, setHere: () => {} })
export const useOrigin = () => useContext(Ctx)

const toHere = (p: GeolocationPosition): Here => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? 0, at: p.timestamp || Date.now() })

/**
 * The starting point distances are measured from. It starts at the person's location when they allow it (the map then
 * flies there), and stays at Champaign when they refuse or the browser cannot tell. A place the person picks before
 * the browser answers wins over the late answer.
 *
 * Once location is allowed, it keeps following the person for the map's dot. Distances stay measured from the first fix
 * (or the place picked), so the list does not reshuffle as the person moves.
 */
export function OriginProvider({ children }: { children: ReactNode }) {
  const [origin, setPlace] = useState(CHAMPAIGN)
  const [here, setHereState] = useState<Here | null>(null)
  const picked = useRef(false)
  const watching = useRef<number | null>(null)
  const setOrigin = useCallback((p: Place) => { picked.current = true; setPlace(p) }, [])

  const follow = useCallback(() => {
    const geo = navigator.geolocation
    if (watching.current !== null || !geo?.watchPosition) return
    watching.current = geo.watchPosition(
      (p) => setHereState(toHere(p)),
      (e) => { if (e.code === 1) { setHereState(null); geo.clearWatch(watching.current!); watching.current = null } }, // revoked
      { enableHighAccuracy: true, maximumAge: 30_000 },
    )
  }, [])
  const setHere = useCallback((p: GeolocationPosition) => { setHereState(toHere(p)); follow() }, [follow])

  useEffect(() => {
    if (!navigator.geolocation) return
    let live = true
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!live) return
        if (!picked.current) setPlace({ label: 'your location', lat: p.coords.latitude, lng: p.coords.longitude })
        setHere(p)
      },
      () => {}, // refused, unavailable or timed out: Champaign stays, and no dot
      { maximumAge: 10 * 60_000, timeout: 15_000 },
    )
    return () => {
      live = false
      if (watching.current !== null) navigator.geolocation.clearWatch?.(watching.current)
      watching.current = null
    }
  }, [setHere])
  return <Ctx.Provider value={{ origin, setOrigin, here, setHere }}>{children}</Ctx.Provider>
}
