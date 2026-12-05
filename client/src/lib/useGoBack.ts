import { useCallback } from 'react'
import { useNavigate } from 'react-router'

/**
 * Returns to the page the person came from, so Back after Profile → Spot lands on the Profile, not the map. When there
 * is no earlier page in this tab's history of the app (they opened a link straight to this page), goes to `fallback`,
 * replacing the current entry so Back does not bounce between the two.
 */
export function useGoBack() {
  const navigate = useNavigate()
  return useCallback((fallback: string) => {
    // React Router's browser history numbers its entries; idx 0 is the first page this tab opened in the app.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [navigate])
}
