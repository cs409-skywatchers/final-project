import { useRef } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Patches the URL's search params (null removes one). Reads the latest params on every call, so two patches in a
 * row (or a patch queued before a re-render) never overwrite each other with stale params.
 */
export function useParamUpdater() {
  const [params, setParams] = useSearchParams()
  const latest = useRef(params)
  latest.current = params
  const patch = useRef((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(latest.current)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null) next.delete(k)
      else next.set(k, v)
    }
    latest.current = next
    setParams(next, { replace: true })
  })
  return { params, patch: patch.current }
}
