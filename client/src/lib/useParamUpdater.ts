import { useRef } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Patches the URL's search params (null removes one). Reads the latest params on every call, so two patches in a
 * row (or a patch queued before a re-render) never overwrite each other with stale params.
 *
 * `patch` is the same function for the component's whole life, but it always calls the latest `setParams`: React
 * Router's `setParams` is bound to the page it was made on, so a long-lived caller (the session, which closes every
 * dialog) using the first one would send the person back to the page the app opened on.
 */
export function useParamUpdater() {
  const [params, setParams] = useSearchParams()
  const latest = useRef(params)
  latest.current = params
  const set = useRef(setParams)
  set.current = setParams
  const patch = useRef((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(latest.current)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null) next.delete(k)
      else next.set(k, v)
    }
    latest.current = next
    set.current(next, { replace: true })
  })
  return { params, patch: patch.current }
}
