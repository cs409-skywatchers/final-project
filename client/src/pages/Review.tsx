import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useGoBack } from '../lib/useGoBack'
import { ApiError, createReview, deleteReview, getToken, editReview, listReviews, uploadPhoto, type Review } from '../api'
import ConfirmDelete from '../components/ConfirmDelete'
import Lightbox from '../components/Lightbox'
import { readExif } from '../lib/exif'
import { Close, Upload } from '../components/Icons'
import NightArt from '../components/NightArt'
import { KIND_LABEL, spotPath } from '../lib/format'
import { useSpotDetail } from '../lib/useSpotDetail'
import { useSession } from '../state/session'

export const REVIEW_REASON = 'Log in to write a review and upload photos.'

const RATINGS = [
  ['accessibility', 'Accessibility', 'Parking, gates and the walk in'],
  ['darkness', 'Darkness', 'How dark the sky really was'],
  ['safety', 'Safety', 'Footing, signal and how secure it felt'],
] as const
type Axis = (typeof RATINGS)[number][0]

const SETTINGS = [
  ['camera', 'Camera model', 'e.g. Sony A7 IV'], ['lens', 'Lens focal length (mm)', 'e.g. 20'], ['aperture', 'Aperture (f-number)', 'e.g. 1.8'],
  ['shutter', 'Shutter speed (s)', 'e.g. 15'], ['iso', 'ISO', 'e.g. 3200'], ['lensModel', 'Lens', 'e.g. Sigma 14mm f/1.8 Art'],
] as const
type Setting = (typeof SETTINGS)[number][0]

interface Attached {
  key: number; file: File; preview: string | null; values: Record<Setting, string>
  /** Night sky, or the way in by day (parking, the gate, the path). */
  kind: 'night' | 'daytime'
  /** The settings read from the photo's own EXIF, so the form can say where they came from. */
  fromPhoto: Setting[]
  caption: string
  /** When the camera says it was taken, "YYYY-MM-DDTHH:MM:SS" on its own clock; null when the file does not say. */
  takenAt: string | null
}
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
const EMPTY: Record<Setting, string> = { camera: '', lens: '', aperture: '', shutter: '', iso: '', lensModel: '' }
const SETTING_KEYS = SETTINGS.map(([k]) => k) as readonly Setting[]
/** Today on the Member's own calendar, "YYYY-MM-DD", the latest night they can have gone. */
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10) }
/** "2026-08-14T23:40:00" -> "August 14, 2026 at 11:40 PM", read as the camera's own clock. */
const takenLabel = (t: string) => new Date(`${t}Z`).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })
const hasAny = (v: Record<Setting, string>) => Object.values(v).some((s) => s.trim())
const fileSize = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`)

/** "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200", leaving out what was not typed. The lens name goes separately. */
export function describeSettings(v: Record<Setting, string>) {
  const t = (s: string) => s.trim()
  return [t(v.camera), t(v.lens) && `${t(v.lens)}mm`, t(v.aperture) && `f/${t(v.aperture)}`, t(v.shutter) && `${t(v.shutter)}s`, t(v.iso) && `ISO ${t(v.iso)}`]
    .filter(Boolean).join(' · ')
}

function Stars({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="rate-row" role="group" aria-label={label}>
      <span><b>{label}</b><small>{hint}</small></span>
      <span className="rate-stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${label} ${n} star${n > 1 ? 's' : ''}`} aria-pressed={value === n} onClick={() => onChange(n)}>
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" className={n <= value ? 'on' : ''}>
              <path d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.2 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8Z" />
            </svg>
          </button>
        ))}
      </span>
      <output>{value ? `${value} of 5` : 'Not rated'}</output>
    </div>
  )
}

export default function Review() {
  const id = useParams().id!
  const goBack = useGoBack()
  const { spot, missing } = useSpotDetail(id)
  const { member, requireLogin, refresh, notify } = useSession()
  const [mine, setMine] = useState<Review | null | undefined>(undefined)
  const [stars, setStars] = useState<Record<Axis, number>>({ accessibility: 0, darkness: 0, safety: 0 })
  const [text, setText] = useState('')
  const [visited, setVisited] = useState('')
  const [attached, setAttached] = useState<Attached[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  // Previews are object URLs; let them go when the page closes.
  const previews = useRef(new Set<string>())
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), [])

  // A Guest who opens this address logs in first; the form shows once the Member's own Review (if any) is known.
  useEffect(() => { if (!member && !getToken()) requireLogin(REVIEW_REASON, () => {}) }, [member, requireLogin])
  useEffect(() => {
    if (!member) return
    listReviews(id).then((all) => {
      const own = all.find((r) => r.author.id === member.id) ?? null
      setMine(own)
      if (own) {
        setStars({ accessibility: own.accessibility, darkness: own.darkness, safety: own.safety })
        setText(own.text)
        setVisited(own.visitedOn ?? '')
      }
    })
  }, [id, member])

  if (missing) {
    return (
      <main className="placeholder">
        <h1>We could not find this Spot</h1>
        <Link className="btn btn-outline" to="/">Back to all Spots</Link>
      </main>
    )
  }
  if (!member) return <main className="placeholder"><h1>Log in to write a review</h1><p>{REVIEW_REASON}</p></main>
  if (!spot || mine === undefined) return <p className="loading">Loading…</p>

  const attach = (files: FileList | null) => {
    const all = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'))
    // The server stores JPEG, PNG and WebP. iPhones save HEIC unless set to "Most Compatible".
    const images = all.filter((f) => ACCEPTED.includes(f.type))
    const refused = all.filter((f) => !ACCEPTED.includes(f.type))
    setError(refused.length ? `${refused.map((f) => f.name).join(', ')} can't be posted. Use JPEG, PNG or WebP photos.` : null)
    const added: Attached[] = images.map((file, i) => {
      const preview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
      if (preview) previews.current.add(preview)
      return { key: Date.now() + i, file, preview, values: { ...EMPTY }, fromPhoto: [], kind: 'night' as const, caption: '', takenAt: null }
    })
    setAttached((l) => [...l, ...added])
    // Fill in what the photo itself knows, without overwriting anything typed meanwhile.
    for (const a of added) {
      readExif(a.file).then((found) => {
        const keys = SETTING_KEYS.filter((k) => found[k])
        const takenAt = found.takenAt ?? null
        if (!keys.length && !takenAt) return
        setAttached((l) => l.map((x) => {
          if (x.key !== a.key) return x
          const filled = keys.filter((k) => !x.values[k].trim())
          return { ...x, takenAt, values: { ...x.values, ...Object.fromEntries(filled.map((k) => [k, found[k]])) }, fromPhoto: filled }
        }))
        // The photo knows the night better than a blank field does.
        if (takenAt && takenAt.slice(0, 10) <= today()) setVisited((v) => v || takenAt.slice(0, 10))
      })
    }
  }
  const change = (key: number, name: Setting, value: string) =>
    setAttached((l) => l.map((a) => (a.key === key ? { ...a, values: { ...a.values, [name]: value }, fromPhoto: a.fromPhoto.filter((k) => k !== name) } : a)))
  /** Copies one photo's settings onto others: the next photo, or every photo. */
  const copySettings = (from: Attached, to: (a: Attached, i: number) => boolean) =>
    setAttached((l) => l.map((a, i) => (a.key !== from.key && to(a, i) ? { ...a, values: { ...from.values }, fromPhoto: [] } : a)))
  const remove = (a: Attached) => {
    if (a.preview) { URL.revokeObjectURL(a.preview); previews.current.delete(a.preview) }
    setAttached((l) => l.filter((x) => x.key !== a.key))
  }
  const viewable = attached.filter((a) => a.preview)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (RATINGS.some(([k]) => !stars[k])) return setError('Rate accessibility, darkness and safety to post your review.')
    setBusy(true); setError(null)
    const described = attached.map((a) => describeSettings(a.values))
    const body = { ...stars, text: text.trim(), cameraSettings: described.find(Boolean) ?? mine?.cameraSettings ?? null, visitedOn: visited || null }
    try {
      await (mine ? editReview(id, body) : createReview(id, body))
      for (const [i, a] of attached.entries()) {
        await uploadPhoto(id, {
          file: a.file, kind: a.kind, cameraSettings: described[i], caption: a.caption.trim(), lens: a.values.lensModel.trim(), takenAt: a.takenAt,
        })
      }
      refresh()
      notify(mine ? 'Review updated' : 'Review posted')
      goBack(spotPath(id)) // to the spot page, or the profile, wherever they started
    } catch (err) {
      setError(err instanceof ApiError ? Object.values(err.fields)[0] ?? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }

  return (
    <main className="review-page">
      <form onSubmit={submit} noValidate>
        <div className="review-spot">
          <span className="thumb"><NightArt seed={id} band /></span>
          <span>
            <h1>{mine ? 'Edit your review' : `Review ${spot.name}`}</h1>
            <p>{KIND_LABEL[spot.kind]} · {spot.distanceMi} mi · Est. Bortle {spot.estimatedBortle}</p>
          </span>
        </div>
        <section>
          <h2>How was it?</h2>
          {RATINGS.map(([key, label, hint]) => (
            <Stars key={key} label={label} hint={hint} value={stars[key]} onChange={(n) => setStars((s) => ({ ...s, [key]: n }))} />
          ))}
        </section>
        <section>
          <h2>Tell others about your night</h2>
          <div className="field area">
            <label htmlFor="rv">Your review</label>
            <textarea id="rv" rows={5} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="What could you see? How was the drive in, the parking and the ground?" />
          </div>
          <div className="field visit-date">
            <label htmlFor="visited">When did you go? <small>(optional)</small></label>
            <input id="visited" type="date" max={today()} min="1990-01-01" value={visited} onChange={(e) => setVisited(e.target.value)} />
          </div>
        </section>
        <section>
          <h2>Add your photos</h2>
          <p className="sub">Night sky shots, and daytime photos of the parking, gate or path in.</p>
          {attached.map((a, i) => {
            const prev = attached[i - 1]
            const n = i + 1
            return (
              <fieldset key={a.key} className="attached">
                <legend className="sr-only">Photo {n}</legend>
                <div className="attached-side">
                  {a.preview ? (
                    <button type="button" className="attached-img" aria-label={`Preview photo ${n}`} onClick={() => setViewing(viewable.indexOf(a))}>
                      <img src={a.preview} alt={`Preview of ${a.file.name}`} />
                      <span className="attached-zoom" aria-hidden="true">Preview</span>
                    </button>
                  ) : (
                    <span className="attached-img"><NightArt seed={a.file.name} band /></span>
                  )}
                  <small className="attached-name" title={a.file.name}>{a.file.name} · {fileSize(a.file.size)}</small>
                </div>
                <div>
                  <span className="attached-head">
                    <b>Camera settings for photo {n}</b>
                    <button type="button" className="icon-btn" aria-label={`Remove photo ${n}`} onClick={() => remove(a)}><Close size={16} /></button>
                  </span>
                  <div className="opts photo-kind" role="group" aria-label={`What photo ${n} shows`}>
                    {([['night', 'Night sky'], ['daytime', 'Daytime access']] as const).map(([k, l]) => (
                      <button key={k} type="button" className="opt" aria-pressed={a.kind === k}
                        onClick={() => setAttached((list) => list.map((x) => (x.key === a.key ? { ...x, kind: k } : x)))}>{l}</button>
                    ))}
                  </div>
                  <div className="field">
                    <label htmlFor={`caption-${a.key}`}>Caption for photo {n} <small>(optional)</small></label>
                    <input id={`caption-${a.key}`} maxLength={280} placeholder={a.kind === 'night' ? 'e.g. Milky Way core over the south ridge' : 'e.g. The gate and the gravel lot'}
                      value={a.caption} onChange={(e) => setAttached((l) => l.map((x) => (x.key === a.key ? { ...x, caption: e.target.value } : x)))} />
                  </div>
                  {a.takenAt && <p className="attached-note">Taken {takenLabel(a.takenAt)}, by the camera's clock.</p>}
                  {a.fromPhoto.length > 0 && <p className="attached-note">Filled in from the photo. Check them, or change anything.</p>}
                  <div className="settings">
                    {SETTINGS.map(([name, label, ph]) => (
                      <div className="field" key={name}>
                        <label htmlFor={`${name}-${a.key}`}>{label}</label>
                        <input id={`${name}-${a.key}`} placeholder={ph} value={a.values[name]} onChange={(e) => change(a.key, name, e.target.value)} />
                      </div>
                    ))}
                  </div>
                  {attached.length > 1 && (
                    <div className="copy-settings">
                      {prev && hasAny(prev.values) && (
                        <button type="button" className="btn-link" onClick={() => copySettings(prev, (x) => x.key === a.key)}>Copy from photo {i}</button>
                      )}
                      {hasAny(a.values) && attached[i + 1] && (
                        <button type="button" className="btn-link" onClick={() => copySettings(a, (_x, j) => j === i + 1)}>Copy to photo {n + 1}</button>
                      )}
                      {hasAny(a.values) && (
                        <button type="button" className="btn-link" onClick={() => copySettings(a, () => true)}>Use for all {attached.length} photos</button>
                      )}
                    </div>
                  )}
                </div>
              </fieldset>
            )
          })}
          <label className="dropzone add-photo">
            <Upload size={26} />
            <span>{attached.length ? 'Add another photo' : 'Add photos'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Choose photos" onChange={(e) => { attach(e.target.files); e.target.value = '' }} />
          </label>
        </section>
        {viewing !== null && viewable[viewing] && (
          <Lightbox title="your new photos" index={viewing} onIndex={setViewing} onClose={() => setViewing(null)}
            photos={viewable.map((a) => ({
              url: a.preview!, caption: a.caption.trim() || a.file.name, credit: 'Not posted yet', tone: 'night' as const,
              detail: [describeSettings(a.values), a.values.lensModel.trim()].filter(Boolean).join(' · ') || null,
            }))} />
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="review-foot">
          <Link className="btn-link" to={spotPath(id)}>Cancel</Link>
          <button className="btn btn-primary" disabled={busy}>{mine ? 'Save changes' : 'Post review'}</button>
        </div>
      </form>
      {mine && (
        <section className="danger-zone">
          <ConfirmDelete label="Delete your review" confirmLabel="Delete review"
            prompt="Delete your review of this Spot? Your ratings and text are removed. Photos you posted stay."
            onConfirm={async () => {
              await deleteReview(id)
              goBack(spotPath(id))
              refresh()
              notify('Review deleted')
            }} />
        </section>
      )}
    </main>
  )
}
