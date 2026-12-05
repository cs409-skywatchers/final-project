import { useState, type FormEvent } from 'react'
import { ApiError, deletePhoto, editPhoto, type Photo } from '../api'
import { useSession } from '../state/session'
import ConfirmDelete from './ConfirmDelete'

/** What the Member who posted a photo can do with it: change its caption, lens, kind and camera settings, or delete it. */
export default function PhotoActions({ spotId, photo }: { spotId: string; photo: Photo }) {
  const { refresh, notify } = useSession()
  const [editing, setEditing] = useState(false)
  const [caption, setCaption] = useState(photo.caption ?? '')
  const [lens, setLens] = useState(photo.lens ?? '')
  const [camera, setCamera] = useState(photo.cameraSettings ?? '')
  const [kind, setKind] = useState(photo.kind)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!editing) {
    return (
      <div className="photo-own">
        <button type="button" className="btn-link" onClick={() => setEditing(true)}>Edit photo details</button>
        <ConfirmDelete label="Delete photo" confirmLabel="Delete photo" prompt="Delete this photo? It is removed for everyone."
          onConfirm={async () => { await deletePhoto(spotId, photo.id); refresh(); notify('Photo deleted') }} />
      </div>
    )
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      await editPhoto(spotId, photo.id, { caption: caption.trim() || null, lens: lens.trim() || null, kind, cameraSettings: camera.trim() || null })
      setEditing(false); setBusy(false)
      refresh(); notify('Photo updated')
    } catch (err) {
      setError(err instanceof ApiError ? Object.values(err.fields)[0] ?? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }
  const id = `photo-${photo.id}`
  return (
    <form className="photo-edit" onSubmit={save} aria-label="Edit photo details" noValidate>
      <div className="field">
        <label htmlFor={`${id}-caption`}>Caption</label>
        <input id={`${id}-caption`} maxLength={280} value={caption} placeholder="e.g. The gate at dusk, looking north" onChange={(e) => setCaption(e.target.value)} />
      </div>
      <div className="opts photo-kind" role="group" aria-label="What the photo shows">
        {([['night', 'Night sky'], ['daytime', 'Daytime access']] as const).map(([k, l]) => (
          <button key={k} type="button" className="opt" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor={`${id}-camera`}>Camera settings</label>
        <input id={`${id}-camera`} value={camera} placeholder="e.g. Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200" onChange={(e) => setCamera(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-lens`}>Lens</label>
        <input id={`${id}-lens`} maxLength={120} value={lens} placeholder="e.g. Sigma 14mm f/1.8 Art" onChange={(e) => setLens(e.target.value)} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="confirm-actions">
        <button type="button" className="btn-link" onClick={() => { setEditing(false); setError(null) }}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>Save photo</button>
      </div>
    </form>
  )
}
