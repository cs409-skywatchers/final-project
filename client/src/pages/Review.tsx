import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, createReview, deleteReview, getToken, editReview, listReviews, uploadPhoto, type Review } from '../api'
import ConfirmDelete from '../components/ConfirmDelete'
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
  ['shutter', 'Shutter speed (s)', 'e.g. 15'], ['iso', 'ISO', 'e.g. 3200'],
] as const
type Setting = (typeof SETTINGS)[number][0]

interface Attached { key: number; file: File; preview: string | null; values: Record<Setting, string> }

/** "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200", leaving out what was not typed. */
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
  const navigate = useNavigate()
  const { spot, missing } = useSpotDetail(id)
  const { member, requireLogin, refresh, notify } = useSession()
  const [mine, setMine] = useState<Review | null | undefined>(undefined)
  const [stars, setStars] = useState<Record<Axis, number>>({ accessibility: 0, darkness: 0, safety: 0 })
  const [text, setText] = useState('')
  const [attached, setAttached] = useState<Attached[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // A Guest who opens this address logs in first; the form shows once the Member's own Review (if any) is known.
  useEffect(() => { if (!member && !getToken()) requireLogin(REVIEW_REASON, () => {}) }, [member, requireLogin])
  useEffect(() => {
    if (!member) return
    listReviews(id).then((all) => {
      const own = all.find((r) => r.author.id === member.id) ?? null
      setMine(own)
      if (own) { setStars({ accessibility: own.accessibility, darkness: own.darkness, safety: own.safety }); setText(own.text) }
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
    const images = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'))
    setAttached((l) => [...l, ...images.map((file, i) => ({
      key: Date.now() + i, file, preview: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
      values: { camera: '', lens: '', aperture: '', shutter: '', iso: '' },
    }))])
  }
  const change = (key: number, name: Setting, value: string) =>
    setAttached((l) => l.map((a) => (a.key === key ? { ...a, values: { ...a.values, [name]: value } } : a)))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (RATINGS.some(([k]) => !stars[k])) return setError('Rate accessibility, darkness and safety to post your review.')
    setBusy(true); setError(null)
    const described = attached.map((a) => describeSettings(a.values))
    const body = { ...stars, text: text.trim(), cameraSettings: described.find(Boolean) ?? mine?.cameraSettings ?? null }
    try {
      await (mine ? editReview(id, body) : createReview(id, body))
      for (const [i, a] of attached.entries()) await uploadPhoto(id, { file: a.file, kind: 'night', cameraSettings: described[i] })
      refresh()
      notify(mine ? 'Review updated' : 'Review posted')
      navigate(spotPath(id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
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
        </section>
        <section>
          <h2>Add your night photos</h2>
          {attached.map((a, i) => (
            <fieldset key={a.key} className="attached">
              <legend className="sr-only">Night photo {i + 1}</legend>
              <span className="attached-img">
                {a.preview ? <img src={a.preview} alt={`Preview of ${a.file.name}`} /> : <NightArt seed={a.file.name} band />}
              </span>
              <div>
                <span className="attached-head">
                  <b>Camera settings for this photo</b>
                  <button type="button" className="icon-btn" aria-label={`Remove photo ${i + 1}`} onClick={() => setAttached((l) => l.filter((x) => x.key !== a.key))}><Close size={16} /></button>
                </span>
                <div className="settings">
                  {SETTINGS.map(([name, label, ph]) => (
                    <div className="field" key={name}>
                      <label htmlFor={`${name}-${a.key}`}>{label}</label>
                      <input id={`${name}-${a.key}`} placeholder={ph} value={a.values[name]} onChange={(e) => change(a.key, name, e.target.value)} />
                    </div>
                  ))}
                </div>
              </div>
            </fieldset>
          ))}
          <label className="dropzone add-photo">
            <Upload size={26} />
            <span>{attached.length ? 'Add another photo' : 'Add a night photo'}</span>
            <input type="file" accept="image/*" multiple hidden aria-label="Choose night photos" onChange={(e) => { attach(e.target.files); e.target.value = '' }} />
          </label>
        </section>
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
              navigate(spotPath(id))
              refresh()
              notify('Review deleted')
            }} />
        </section>
      )}
    </main>
  )
}
