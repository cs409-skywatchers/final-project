import { useState } from 'react'
import { ApiError } from '../api'

/**
 * A "Delete …" link that asks once more in place before it runs `onConfirm`.
 * What the server says (e.g. "Other members have posted here") shows in the same spot.
 */
export default function ConfirmDelete({ label, prompt, confirmLabel, onConfirm }: {
  label: string; prompt: string; confirmLabel: string; onConfirm: () => Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!asking) {
    return <button type="button" className="btn-link danger-link" onClick={() => setAsking(true)}>{label}</button>
  }
  const confirm = async () => {
    setBusy(true); setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }
  return (
    <div className="confirm-delete" role="group" aria-label={label}>
      <p>{prompt}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="confirm-actions">
        <button type="button" className="btn-link" onClick={() => { setAsking(false); setError(null) }}>Cancel</button>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={confirm}>{confirmLabel}</button>
      </div>
    </div>
  )
}
