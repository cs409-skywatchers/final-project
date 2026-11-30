import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Place } from '../api/geocode'

export const CHAMPAIGN: Place = { label: 'Champaign', lat: 40.1164, lng: -88.2434 }

const Ctx = createContext<{ origin: Place; setOrigin: (p: Place) => void }>({ origin: CHAMPAIGN, setOrigin: () => {} })
export const useOrigin = () => useContext(Ctx)

/** The starting point distances are measured from. */
export function OriginProvider({ children }: { children: ReactNode }) {
  const [origin, setOrigin] = useState(CHAMPAIGN)
  return <Ctx.Provider value={{ origin, setOrigin }}>{children}</Ctx.Provider>
}
