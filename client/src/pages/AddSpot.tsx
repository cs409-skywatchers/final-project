import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { createSpot, getToken, listSpots, type Answer, type Direction, type Hazard, type SpotSummary } from '../api'
import { parseCoordinates } from '../api/geocode'
import { ADD_REASON } from '../components/Header'
import { Check, Close, Locate, Moon, Spark, Sun, Upload } from '../components/Icons'
import SpotMap from '../components/SpotMap'
import { DIRECTION_LABEL, HAZARD_LABEL, spotPath } from '../lib/format'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'
import { useTheme } from '../state/theme'

interface Opt { value: string; title: string; sub?: string; answer?: Answer }
const PARKING: Opt[] = [
  { value: 'open', title: 'Open 24-hour lot', sub: 'Paved or gravel lot that stays open overnight', answer: 'yes' },
  { value: 'roadside', title: 'Roadside pullout', sub: 'Legal shoulder or pullout parking', answer: 'yes' },
  { value: 'closes', title: 'Closes at a set time', sub: 'Gate or lot closes, such as at 10 pm', answer: 'no' },
  { value: 'none', title: 'No overnight parking', sub: 'Drop-off or day use only', answer: 'no' },
]
const CELL: Opt[] = [
  { value: 'none', title: 'No signal', answer: 'no' }, { value: 'weak', title: 'Weak', answer: 'yes' }, { value: 'good', title: 'Good', answer: 'yes' },
]
const TERRAIN: Opt[] = [
  { value: 'grass', title: 'Flat grass', sub: 'Easy for tripods' },
  { value: 'gravel', title: 'Gravel or paved', sub: 'Level and firm' },
  { value: 'rocky', title: 'Rocky or uneven', sub: 'Watch your footing' },
  { value: 'sand', title: 'Sand', sub: 'Soft; bring tripod pads' },
]
const DIRECTIONS = Object.keys(DIRECTION_LABEL) as Direction[]
const HAZARDS = Object.keys(HAZARD_LABEL) as Hazard[]
const label = (opts: Opt[], v: string | null) => opts.find((o) => o.value === v)?.title ?? null

const fmtCoords = (p: [number, number]) => `${Math.abs(p[0]).toFixed(4)}° ${p[0] >= 0 ? 'N' : 'S'}, ${Math.abs(p[1]).toFixed(4)}° ${p[1] >= 0 ? 'E' : 'W'}`
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

interface Photo { url: string; caption: string }

function Choice({ legend, children }: { legend: string; children: ReactNode }) {
  return <fieldset className="choice"><legend>{legend}</legend>{children}</fieldset>
}
function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="field area"><label htmlFor={id}>{label}</label>{children}</div>
}
/** A row of buttons; `pressed` says which are on. Cards show a subtitle, chips do not. */
function Options({ opts, pressed, onPick }: { opts: { value: string; title: string; sub?: string }[]; pressed: (v: string) => boolean; onPick: (v: string) => void }) {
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
  const navigate = useNavigate()
  const { origin } = useOrigin()
  const { requireLogin, notify } = useSession()
  const { theme, toggle: toggleTheme } = useTheme()
  const [pin, setPin] = useState<[number, number] | null>(null)
  const [typed, setTyped] = useState('')
  const [tips, setTips] = useState('')
  const [parking, setParking] = useState<string | null>(null)
  const [cell, setCell] = useState<string | null>(null)
  const [terrain, setTerrain] = useState<string | null>(null)
  const [directions, setDirections] = useState<Direction[]>([])
  const [hazards, setHazards] = useState<Hazard[]>([])
  const [other, setOther] = useState('')
  const [name, setName] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [listed, setListed] = useState<SpotSummary[]>([])
  const [published, setPublished] = useState<{ spot: SpotSummary; photos: number } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { listSpots({ lat: origin.lat, lng: origin.lng }).then((r) => setListed(r.spots), () => {}) }, [origin])

  const signedIn = !!getToken()
  const asked = Number(params.get('step'))
  const step = !pin ? 1 : asked >= 1 && asked <= 4 ? asked : 1
  const go = (n: number) => patch({ step: String(n) })
  const canContinue = step === 1 ? !!pin : step === 4 ? !!name.trim() && !busy : true

  const drop = (lat: number, lng: number) => { setPin([lat, lng]); setTyped('') }
  const typeCoords = (text: string) => {
    setTyped(text)
    const p = parseCoordinates(text)
    if (p) setPin([p.lat, p.lng])
  }
  const gps = () => {
    if (!navigator.geolocation) return notify('This browser cannot share your location. Click the map or type coordinates instead.')
    navigator.geolocation.getCurrentPosition(
      (p) => drop(p.coords.latitude, p.coords.longitude),
      () => notify('Location is blocked. Click the map or type coordinates instead.'),
    )
  }
  const addFiles = (files: FileList | null) =>
    setPhotos((l) => [...l, ...Array.from(files ?? []).filter((f) => f.type.startsWith('image/')).map((f) => ({ url: URL.createObjectURL(f), caption: f.name.replace(/\.[^.]+$/, '') }))])

  const publish = async () => {
    if (!pin) return
    setBusy(true)
    try {
      const spot = await createSpot({
        name: name.trim(), lat: pin[0], lng: pin[1],
        overnightParking: PARKING.find((o) => o.value === parking)?.answer ?? 'unknown',
        cellService: CELL.find((o) => o.value === cell)?.answer ?? 'unknown',
        parkingNote: label(PARKING, parking), terrain: label(TERRAIN, terrain),
        gettingThere: [tips.trim(), other.trim()].filter(Boolean).join('\n\n') || null,
        hazards, viewingDirections: directions,
      })
      setPublished({ spot, photos: photos.length })
    } catch {
      notify('Could not publish the Spot. Try again.')
    } finally {
      setBusy(false)
    }
  }
  const next = () => (step === 4 ? publish() : go(step + 1))
  const back = () => (step === 1 ? navigate('/') : go(step - 1))

  if (!signedIn) {
    return (
      <main className="placeholder">
        <h1>Add a spot</h1>
        <p>{ADD_REASON}</p>
        <button className="btn btn-primary" onClick={() => requireLogin(ADD_REASON, () => {})}>Log in</button>
      </main>
    )
  }

  const bar = (
    <header className="add-head">
      <Link className="brand" to="/"><Spark /> skywindow</Link>
      {!published && <span className="step-of">Step {step} of 4</span>}
      <button className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}>
        {theme === 'dark' ? <Sun /> : <Moon />}
      </button>
      <Link className="btn-pill" to="/">Save &amp; exit</Link>
    </header>
  )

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
              <span>{published.photos} daytime {published.photos === 1 ? 'photo' : 'photos'}</span>
            </span>
          </div>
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
              <button className="btn btn-outline gps" onClick={gps}><Locate size={18} /> Use my GPS</button>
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
              <SpotMap spots={listed} center={[origin.lat, origin.lng]} zoom={8} popup={false} controls={false} onMapClick={drop} pin={pin} />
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
