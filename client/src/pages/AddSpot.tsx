import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useGoBack } from '../lib/useGoBack'
import { createSpot, listSpots, uploadPhoto, type Answer, type Direction, type Hazard, type SpotSummary } from '../api'
import { parseCoordinates } from '../api/geocode'
import { ADD_REASON } from '../components/Bars'
import { Check, Close, Locate, Upload } from '../components/Icons'
import SpotMap from '../components/SpotMap'
import { DIRECTION_LABEL, HAZARD_LABEL, spotPath } from '../lib/format'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

export interface Opt { value: string; title: string; sub?: string; answer?: Answer }
export const PARKING: Opt[] = [
  { value: 'open', title: 'Open 24-hour lot', sub: 'Paved or gravel lot that stays open overnight', answer: 'yes' },
  { value: 'roadside', title: 'Roadside pullout', sub: 'Overnight parking is permitted at this pullout', answer: 'yes' },
  { value: 'closes', title: 'Closes at a set time', sub: 'Gate or lot closes, such as at 10 pm', answer: 'no' },
  { value: 'none', title: 'No overnight parking', sub: 'Drop-off or day use only', answer: 'no' },
]
const CELL: Opt[] = [
  { value: 'none', title: 'No signal', answer: 'no' }, { value: 'weak', title: 'Weak', answer: 'yes' }, { value: 'good', title: 'Good', answer: 'yes' },
]
export const TERRAIN: Opt[] = [
  { value: 'grass', title: 'Flat grass', sub: 'Easy for tripods' },
  { value: 'gravel', title: 'Gravel or paved', sub: 'Level and firm' },
  { value: 'rocky', title: 'Rocky or uneven', sub: 'Watch your footing' },
  { value: 'sand', title: 'Sand', sub: 'Soft; bring tripod pads' },
]
export const DIRECTIONS = Object.keys(DIRECTION_LABEL) as Direction[]
export const HAZARDS = Object.keys(HAZARD_LABEL) as Hazard[]
export const label = (opts: Opt[], v: string | null) => opts.find((o) => o.value === v)?.title ?? null

const fmtCoords = (p: [number, number]) => `${Math.abs(p[0]).toFixed(4)}° ${p[0] >= 0 ? 'N' : 'S'}, ${Math.abs(p[1]).toFixed(4)}° ${p[1] >= 0 ? 'E' : 'W'}`
/** "22:00" -> "10:00 PM". */
export const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
/** The hours a "Closes at a set time" spot keeps, e.g. "Closes at 10:00 PM · opens at 6:00 AM". */
export const hoursText = (closes: string, opens: string) =>
  [closes && `Closes at ${clock(closes)}`, opens && `${closes ? 'opens' : 'Opens'} at ${clock(opens)}`].filter(Boolean).join(' · ') || null
export const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

interface Photo { url: string; caption: string; file: File }
/** What the server stores; anything else (HEIC from an iPhone, GIF) is left out with a note. */
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
/** "12" -> 12; "" -> null. */
export const capacity = (text: string) => (text.trim() === '' ? null : Math.max(0, Math.round(Number(text))) || 0)

export function Choice({ legend, children }: { legend: string; children: ReactNode }) {
  return <fieldset className="choice"><legend>{legend}</legend>{children}</fieldset>
}
export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="field area"><label htmlFor={id}>{label}</label>{children}</div>
}
/** A row of buttons; `pressed` says which are on. Cards show a subtitle, chips do not. */
export function Options({ opts, pressed, onPick }: { opts: { value: string; title: string; sub?: string }[]; pressed: (v: string) => boolean; onPick: (v: string) => void }) {
  return (
    <div className={opts[0].sub ? 'opts cards' : 'opts'}>
      {opts.map((o) => (
        <button key={o.value} type="button" className="opt" aria-pressed={pressed(o.value)} onClick={() => onPick(o.value)}>
          <b>{o.title}</b>{o.sub && <span>{o.sub}</span>}
        </button>
      ))}
    </div>
  )
}

/** Add another spot starts the flow over with empty fields. */
export default function AddSpot() {
  const [run, setRun] = useState(0)
  const { patch } = useParamUpdater()
  return <AddFlow key={run} again={() => { patch({ step: '1' }); setRun((r) => r + 1) }} />
}

function AddFlow({ again }: { again: () => void }) {
  const { params, patch } = useParamUpdater()
  const goBack = useGoBack()
  const { origin, here } = useOrigin()
  const { requireLogin, notify } = useSession()
  const [pin, setPin] = useState<[number, number] | null>(null)
  // Where the map looks: it moves to a pin from GPS or typed coordinates (a click drops the pin where the person is already looking).
  const [view, setView] = useState<{ center: [number, number]; zoom: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [typed, setTyped] = useState('')
  const [tips, setTips] = useState('')
  const [parking, setParking] = useState<string | null>(null)
  const [closesAt, setClosesAt] = useState('')
  const [cars, setCars] = useState('')
  const [about, setAbout] = useState('')
  const [opensAt, setOpensAt] = useState('')
  const [cell, setCell] = useState<string | null>(null)
  const [terrain, setTerrain] = useState<string | null>(null)
  const [directions, setDirections] = useState<Direction[]>([])
  const [hazards, setHazards] = useState<Hazard[]>([])
  const [other, setOther] = useState('')
  const [name, setName] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [listed, setListed] = useState<SpotSummary[]>([])
  const [published, setPublished] = useState<{ spot: SpotSummary; photos: number; failed: number } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { listSpots({ lat: origin.lat, lng: origin.lng }).then((r) => setListed(r.spots), () => {}) }, [origin])

  const asked = Number(params.get('step'))
  const step = asked >= 1 && asked <= 4 ? asked : 1
  const go = (n: number) => patch({ step: String(n) })
  const canContinue = step === 1 ? !!pin : step === 4 ? !!pin && !!name.trim() && !busy : true

  const drop = (lat: number, lng: number) => { setPin([lat, lng]); setTyped('') }
  const typeCoords = (text: string) => {
    setTyped(text)
    const p = parseCoordinates(text)
    if (p) { setPin([p.lat, p.lng]); setView({ center: [p.lat, p.lng], zoom: 12 }) }
  }
  const dropHere = (lat: number, lng: number) => {
    drop(lat, lng)
    setView({ center: [lat, lng], zoom: 15 })
    notify('Pin dropped at your location')
  }
  const gps = () => {
    // The map already follows the person once location is allowed: use that fix if it is under a minute old.
    if (here && Date.now() - here.at < 60_000) return dropHere(here.lat, here.lng)
    if (!navigator.geolocation) return notify('This browser cannot share your location. Click the map or type coordinates instead.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); dropHere(p.coords.latitude, p.coords.longitude) },
      (e) => {
        setLocating(false)
        notify(e.code === 1
          ? 'Location is blocked for this site. Allow it in your browser (and in your system settings on a Mac), or click the map instead.'
          : e.code === 3
            ? 'Finding your location took too long. Try again, or click the map or type coordinates instead.'
            : "Your device couldn't find its location. Click the map or type coordinates instead.")
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  }
  const addFiles = (files: FileList | null) => {
    const all = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'))
    const refused = all.filter((f) => !ACCEPTED.includes(f.type))
    if (refused.length) notify(`${refused.map((f) => f.name).join(', ')} can't be posted. Use JPEG, PNG or WebP photos.`)
    setPhotos((l) => [...l, ...all.filter((f) => ACCEPTED.includes(f.type)).map((file) => ({ file, url: URL.createObjectURL(file), caption: file.name.replace(/\.[^.]+$/, '') }))])
  }

  const publish = async () => {
    if (!pin) return
    setBusy(true)
    try {
      const spot = await createSpot({
        name: name.trim(), lat: pin[0], lng: pin[1],
        overnightParking: PARKING.find((o) => o.value === parking)?.answer ?? 'unknown',
        cellService: CELL.find((o) => o.value === cell)?.answer ?? 'unknown',
        parkingNote: label(PARKING, parking), terrain: label(TERRAIN, terrain),
        accessHours: parking === 'closes' ? hoursText(closesAt, opensAt) : null,
        gettingThere: [tips.trim(), other.trim()].filter(Boolean).join('\n\n') || null,
        hazards, viewingDirections: directions,
        parkingCapacity: parking && parking !== 'none' ? capacity(cars) : null,
        description: about.trim() || null,
      })
      // The Spot is live once created; its daytime photos follow. One that fails does not undo the Spot.
      let failed = 0
      for (const p of photos) {
        await uploadPhoto(spot.id, { file: p.file, kind: 'daytime', cameraSettings: '', caption: p.caption.trim() }).catch(() => { failed++ })
      }
      setPublished({ spot, photos: photos.length - failed, failed })
    } catch {
      notify('Could not publish the Spot. Try again.')
    } finally {
      setBusy(false)
    }
  }
  // A Guest can fill the steps in; publishing asks them to log in first.
  const next = () => (step === 4 ? requireLogin(ADD_REASON, publish) : go(step + 1))
  const back = () => (step === 1 ? goBack('/') : go(step - 1))

  const bar = !published && <p className="step-of">Step {step} of 4</p>

  if (published) {
    const { spot } = published
    return (
      <div className="add">
        {bar}
        <main className="add-done">
          <span className="done-mark"><Check size={36} /></span>
          <h1>Your spot is live</h1>
          <p>Thanks for mapping it. Other stargazers can now find it, add photos and post status updates.</p>
          <div className="done-card">
            <span className="thumb day" aria-hidden="true" />
            <span>
              <b>{spot.name}</b>
              <span>{fmtCoords([spot.lat, spot.lng])}</span>
              <span>Estimated Bortle {spot.estimatedBortle}</span>
              {spot.bortleBasis === 'nearby_catalogue' && <small>From the nearest catalogue spot</small>}
              <span>{published.photos} daytime {published.photos === 1 ? 'photo' : 'photos'}</span>
            </span>
          </div>
          {published.failed > 0 && (
            <p className="form-error" role="alert">
              {published.failed} {published.failed === 1 ? 'photo' : 'photos'} did not upload. Add {published.failed === 1 ? 'it' : 'them'} from the spot page.
            </p>
          )}
          <div className="done-actions">
            <Link className="btn btn-primary" to="/">View on map</Link>
            <Link className="btn btn-outline" to={spotPath(spot.id)}>Open spot page</Link>
            <button className="btn btn-outline" onClick={again}>Add another spot</button>
          </div>
        </main>
      </div>
    )
  }

  const rows: [string, string | null][] = [
    ['Location', pin ? fmtCoords(pin) : null], ['Name', name.trim() || null], ['Parking', label(PARKING, parking)],
    ...(parking === 'closes' ? [['Hours', hoursText(closesAt, opensAt)] as [string, string | null]] : []),
    ['Cell service', label(CELL, cell)], ['Terrain', label(TERRAIN, terrain)],
    ['Safety notes', hazards.length ? `${hazards.length} flagged` : null],
    ['Daytime photos', photos.length ? `${photos.length} added` : null],
  ]

  return (
    <div className="add">
      {bar}
      <main className={`add-body step-${step}`}>
        {step === 1 && (
          <>
            <div className="add-col">
              <h1>Where is the spot?</h1>
              <p>Click anywhere on the map to drop a pin. If you're on site, use your GPS for the exact spot. Dots show spots that are already listed.</p>
              <button className="btn btn-outline gps" onClick={gps} disabled={locating} aria-busy={locating}><Locate size={18} /> {locating ? 'Finding you…' : 'Use my GPS'}</button>
              <div className="coords">
                <span>Latitude<output aria-label="Latitude">{pin ? pin[0].toFixed(4) : '—'}</output></span>
                <span>Longitude<output aria-label="Longitude">{pin ? pin[1].toFixed(4) : '—'}</output></span>
              </div>
              <div className="field area">
                <label htmlFor="co">Or type coordinates</label>
                <input id="co" placeholder="e.g. 40.3600, -87.8800" value={typed} onChange={(e) => typeCoords(e.target.value)} />
              </div>
            </div>
            <div className="add-map">
              <SpotMap spots={listed} center={view?.center ?? [origin.lat, origin.lng]} zoom={view?.zoom ?? 8} popup={false} controls={false} onMapClick={drop} pin={pin} />
              <span className="map-hint">Click the map to move the pin</span>
            </div>
          </>
        )}
        {step === 2 && (
          <div className="add-col wide">
            <h1>How do people get in?</h1>
            <p>The details that keep stargazers from being turned away at the gate.</p>
            <Field id="tp" label="Access tips">
              <textarea id="tp" rows={3} placeholder="e.g. Park at the pullout 200 m past mile marker 4, then walk the mowed path east." value={tips} onChange={(e) => setTips(e.target.value)} />
            </Field>
            <Choice legend="Overnight parking">
              <Options opts={PARKING} pressed={(v) => parking === v} onPick={(v) => setParking(parking === v ? null : v)} />
              {parking && parking !== 'none' && (
                <div className="field cars">
                  <label htmlFor="cars">How many cars fit? <small>(optional)</small></label>
                  <input id="cars" type="number" inputMode="numeric" min={0} max={10000} value={cars} onChange={(e) => setCars(e.target.value)} />
                </div>
              )}
              {parking === 'closes' && (
                <div className="hours">
                  <div className="field">
                    <label htmlFor="closes">Closes at</label>
                    <input id="closes" type="time" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="opens">Opens at <small>(optional)</small></label>
                    <input id="opens" type="time" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
                  </div>
                  <p className="hours-hint">So stargazers know when to be back at the car.</p>
                </div>
              )}
            </Choice>
            <Choice legend="Cell service on site">
              <Options opts={CELL} pressed={(v) => cell === v} onPick={(v) => setCell(cell === v ? null : v)} />
            </Choice>
          </div>
        )}
        {step === 3 && (
          <div className="add-col wide">
            <h1>Ground and safety</h1>
            <p>Help people arrive prepared, especially if they're on their own after dark.</p>
            <Choice legend="Terrain where you set up">
              <Options opts={TERRAIN} pressed={(v) => terrain === v} onPick={(v) => setTerrain(terrain === v ? null : v)} />
            </Choice>
            <Choice legend="Clear horizon toward">
              <Options opts={DIRECTIONS.map((d) => ({ value: d, title: DIRECTION_LABEL[d] }))} pressed={(v) => directions.includes(v as Direction)} onPick={(v) => setDirections(toggle(directions, v as Direction))} />
            </Choice>
            <Choice legend="Safety hazards">
              <Options opts={HAZARDS.map((h) => ({ value: h, title: HAZARD_LABEL[h] }))} pressed={(v) => hazards.includes(v as Hazard)} onPick={(v) => setHazards(toggle(hazards, v as Hazard))} />
            </Choice>
            <Field id="ot" label="Anything else people should know?">
              <textarea id="ot" rows={3} placeholder="e.g. Farm equipment uses the lane before 7 am." value={other} onChange={(e) => setOther(e.target.value)} />
            </Field>
          </div>
        )}
        {step === 4 && (
          <>
            <div className="add-col">
              <h1>Add daytime reference photos</h1>
              <p>Show the entrance, where to park and the path in, so people can find it after dark.</p>
              <Field id="nm" label="Spot name">
                <input id="nm" placeholder="e.g. Sangamon River overlook" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field id="ab" label="Describe the spot (optional)">
                <textarea id="ab" rows={2} maxLength={2000} placeholder="e.g. A quiet river bend with a wide view south." value={about} onChange={(e) => setAbout(e.target.value)} />
              </Field>
              <label className="dropzone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files) }}>
                <Upload size={26} />
                <b>Drag photos here</b>
                <u>or browse your files</u>
                <input type="file" accept="image/*" multiple className="sr-only" aria-label="Daytime photos" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
              </label>
              {photos.length > 0 && (
                <ul className="thumbs">
                  {photos.map((p, i) => (
                    <li key={p.url}>
                      <span className="thumb day"><img src={p.url} alt="" /></span>
                      <button className="remove" aria-label={`Remove photo: ${p.caption}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}><Close size={16} /></button>
                      <input aria-label={`Caption for photo ${i + 1}`} placeholder="Add a caption" value={p.caption} onChange={(e) => setPhotos(photos.map((q, j) => (j === i ? { ...q, caption: e.target.value } : q)))} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <aside className="summary" aria-label="Ready to publish">
              <h2>Ready to publish</h2>
              <dl>
                {rows.map(([k, v]) => (
                  <div key={k}><dt><span className={v ? 'ok' : ''} aria-hidden="true">{v ? '✓' : '–'}</span>{k}</dt><dd>{v ?? (k === 'Name' ? 'Not named yet' : 'Not set')}</dd></div>
                ))}
              </dl>
              <p>Your spot appears on the map right away. Others can add photos, reviews and status updates.</p>
            </aside>
          </>
        )}
      </main>
      <div className="progress" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}</div>
      <footer className="add-foot">
        <button className="btn-link" onClick={back}>Back</button>
        <button className="btn btn-ink" disabled={!canContinue} onClick={next}>{step === 4 ? 'Publish spot' : 'Next'}</button>
      </footer>
    </div>
  )
}
