import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useGoBack } from '../lib/useGoBack'
import { ApiError, editSpot, getToken, type Answer, type Direction, type Hazard, type SpotDetail } from '../api'
import { DIRECTION_LABEL, HAZARD_LABEL, spotPath } from '../lib/format'
import { useSpotDetail } from '../lib/useSpotDetail'
import { useSession } from '../state/session'
import { Choice, DIRECTIONS, Field, HAZARDS, Options, PARKING, TERRAIN, capacity, hoursText, toggle } from './AddSpot'

const EDIT_REASON = 'Log in to edit the spots you added.'
const UNSURE = { value: 'unknown', title: 'Not sure', sub: 'Nobody has checked yet', answer: 'unknown' as const }
const PARKING_OPTS = [...PARKING, UNSURE]
const CELL_OPTS = [{ value: 'yes', title: 'Signal' }, { value: 'no', title: 'No signal' }, { value: 'unknown', title: 'Not sure' }]

/** "Closes at 10:00 PM · opens at 6:30 AM" -> { closes: '22:00', opens: '06:30' }, the inverse of hoursText. */
export function parseHours(text: string | null) {
  const time = (word: string) => {
    const m = text?.match(new RegExp(`${word} at (\\d{1,2}):(\\d{2}) (AM|PM)`, 'i'))
    if (!m) return ''
    const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)
    return `${String(h).padStart(2, '0')}:${m[2]}`
  }
  return { closes: time('closes'), opens: time('opens') }
}

/** Which parking card a Spot's note matches; "unknown" when nobody said, null when the note is the Member's own words. */
function parkingChoice(spot: SpotDetail) {
  const card = PARKING.find((o) => o.title === spot.parkingNote)
  if (card) return card.value
  return spot.overnightParking === 'unknown' && !spot.parkingNote ? 'unknown' : null
}

/** `/spots/:id/edit`: the Member who added a Spot changes what they said about it. The pin stays where it is. */
export default function EditSpot() {
  const id = useParams().id!
  const { spot, missing } = useSpotDetail(id)
  const { member, requireLogin } = useSession()
  useEffect(() => { if (!member && !getToken()) requireLogin(EDIT_REASON, () => {}) }, [member, requireLogin])

  if (missing) {
    return <main className="placeholder"><h1>We could not find this Spot</h1><Link className="btn btn-outline" to="/">Back to all Spots</Link></main>
  }
  if (!member) return <main className="placeholder"><h1>Log in to edit this spot</h1><p>{EDIT_REASON}</p></main>
  if (!spot) return <p className="loading">Loading…</p>
  if (spot.addedBy?.id !== member.id) {
    return (
      <main className="placeholder">
        <h1>Only the member who added this spot can edit it</h1>
        <p>Seen something that changed? Post a field update instead.</p>
        <Link className="btn btn-outline" to={spotPath(id)}>Back to the spot</Link>
      </main>
    )
  }
  return <EditForm key={spot.id} spot={spot} />
}

function EditForm({ spot }: { spot: SpotDetail }) {
  const goBack = useGoBack()
  const { refresh, notify } = useSession()
  const hours = parseHours(spot.accessHours)
  const [name, setName] = useState(spot.name)
  const [about, setAbout] = useState(spot.description ?? '')
  const [tips, setTips] = useState(spot.gettingThere ?? '')
  const [parking, setParking] = useState<string | null>(parkingChoice(spot))
  const [closesAt, setClosesAt] = useState(hours.closes)
  const [opensAt, setOpensAt] = useState(hours.opens)
  const [cars, setCars] = useState(spot.parkingCapacity == null ? '' : String(spot.parkingCapacity))
  const [cell, setCell] = useState<Answer>(spot.cellService)
  const [terrain, setTerrain] = useState<string | null>(TERRAIN.find((o) => o.title === spot.terrain)?.value ?? null)
  const [horizon, setHorizon] = useState(spot.horizon ?? '')
  const [directions, setDirections] = useState<Direction[] | null>(spot.viewingDirections)
  const [hazards, setHazards] = useState<Hazard[] | null>(spot.hazards)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const card = PARKING_OPTS.find((o) => o.value === parking)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErrors({ name: 'Name the Spot.' })
    setBusy(true); setErrors({}); setFormError(null)
    try {
      await editSpot(spot.id, {
        name: name.trim(),
        description: about.trim() || null,
        gettingThere: tips.trim() || null,
        // A note in the Member's own words (no card picked) stays as it was.
        ...(card && {
          overnightParking: card.answer!,
          parkingNote: card.value === 'unknown' ? null : card.title,
          accessHours: card.value === 'closes' ? hoursText(closesAt, opensAt) : null,
        }),
        parkingCapacity: parking === 'none' ? null : capacity(cars),
        cellService: cell,
        ...(terrain && { terrain: TERRAIN.find((o) => o.value === terrain)!.title }),
        horizon: horizon.trim() || null,
        viewingDirections: directions,
        hazards,
      })
      refresh()
      notify('Spot updated')
      goBack(spotPath(spot.id))
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields)
      else setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }

  return (
    <main className="edit-spot">
      <form onSubmit={save} noValidate>
        <h1>Edit {spot.name}</h1>
        <p className="sub">Change what you said about this spot. The pin stays where you dropped it.</p>

        <Field id="es-name" label="Spot name">
          <input id="es-name" maxLength={120} value={name} aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {errors.name && <p className="field-error">{errors.name}</p>}
        <Field id="es-about" label="About this spot">
          <textarea id="es-about" rows={3} maxLength={2000} placeholder="e.g. A quiet river bend with a wide view south." value={about} onChange={(e) => setAbout(e.target.value)} />
        </Field>
        <Field id="es-tips" label="Access tips">
          <textarea id="es-tips" rows={3} maxLength={2000} placeholder="e.g. Park at the pullout past mile marker 4, then walk the mowed path east." value={tips} onChange={(e) => setTips(e.target.value)} />
        </Field>

        <Choice legend="Overnight parking">
          {!card && spot.parkingNote && <p className="hours-hint">Now: "{spot.parkingNote}". Pick one to replace it.</p>}
          <Options opts={PARKING_OPTS} pressed={(v) => parking === v} onPick={setParking} />
          {parking && parking !== 'none' && parking !== 'unknown' && (
            <div className="field cars">
              <label htmlFor="es-cars">How many cars fit? <small>(optional)</small></label>
              <input id="es-cars" type="number" inputMode="numeric" min={0} max={10000} value={cars} onChange={(e) => setCars(e.target.value)} />
            </div>
          )}
          {parking === 'closes' && (
            <div className="hours">
              <div className="field">
                <label htmlFor="es-closes">Closes at</label>
                <input id="es-closes" type="time" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="es-opens">Opens at <small>(optional)</small></label>
                <input id="es-opens" type="time" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
              </div>
            </div>
          )}
        </Choice>
        <Choice legend="Cell service on site">
          <Options opts={CELL_OPTS} pressed={(v) => cell === v} onPick={(v) => setCell(v as Answer)} />
        </Choice>
        <Choice legend="Terrain where you set up">
          {!terrain && spot.terrain && <p className="hours-hint">Now: "{spot.terrain}". Pick one to replace it.</p>}
          <Options opts={TERRAIN} pressed={(v) => terrain === v} onPick={(v) => setTerrain(terrain === v ? null : v)} />
        </Choice>
        <Field id="es-horizon" label="What blocks the horizon?">
          <input id="es-horizon" maxLength={500} placeholder="e.g. Tree line to the north; open to the south" value={horizon} onChange={(e) => setHorizon(e.target.value)} />
        </Field>
        <Choice legend="Clear horizon toward">
          <Options opts={DIRECTIONS.map((d) => ({ value: d, title: DIRECTION_LABEL[d] }))} pressed={(v) => !!directions?.includes(v as Direction)}
            onPick={(v) => setDirections(toggle(directions ?? [], v as Direction))} />
        </Choice>
        <Choice legend="Safety hazards">
          <Options opts={HAZARDS.map((h) => ({ value: h, title: HAZARD_LABEL[h] }))} pressed={(v) => !!hazards?.includes(v as Hazard)}
            onPick={(v) => setHazards(toggle(hazards ?? [], v as Hazard))} />
        </Choice>

        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="review-foot">
          <Link className="btn-link" to={spotPath(spot.id)}>Cancel</Link>
          <button className="btn btn-primary" disabled={busy}>Save changes</button>
        </div>
      </form>
    </main>
  )
}
