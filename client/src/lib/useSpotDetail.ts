import { useEffect, useState } from 'react'
import { ApiError, getSpot, type SpotDetail } from '../api'
import { useOrigin } from '../state/origin'

/** Loads a Spot's detail for pages and dialogs that name the Spot they are about. */
export function useSpotDetail(id: string | undefined) {
  const { origin } = useOrigin()
  const [spot, setSpot] = useState<SpotDetail | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    if (!id) return
    const ctl = new AbortController()
    getSpot(id, origin, ctl.signal)
      .then(setSpot)
      .catch((e) => { if (!ctl.signal.aborted) setMissing(e instanceof ApiError && e.status === 404) })
    return () => ctl.abort()
  }, [id, origin])
  return { spot: spot?.id === id ? spot : null, missing }
}
