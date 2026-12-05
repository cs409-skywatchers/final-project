import { useEffect, useId, useRef, useState } from 'react'
import type { SpotKind } from '../api'
import { KIND_LABEL } from '../lib/format'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'
import { Heart, Signal, Sliders, Close } from './Icons'

// A third of the catalogue is Bortle 1–2, so ≤ 2 picks out the darkest skies on their own.
export const BORTLES = ['2', '3', '4', '5'] as const
/** spots.kind, in the order the panel shows them. */
export const KINDS: SpotKind[] = ['campground', 'parking_lot', 'state_park_reference', 'member_spot']
export const DISTANCES = ['50', '100', '150', 'any'] as const
export const DEFAULT_DISTANCE = '100'

export interface Filters {
  bortle: string | null
  dist: string
  /** Empty = every kind. */
  kinds: SpotKind[]
  /** Confirmed free entry only. */
  free: boolean
  parking: boolean
  cell: boolean
  /** Carriers predicted outdoors; a Spot matches if it has any of them. "any" = at least one carrier. Empty = off. */
  carriers: string[]
  tested?: boolean
  saved: boolean
}

export function useFilters() {
  const { params, patch } = useParamUpdater()
  const bortle = params.get('bortle')
  const dist = params.get('dist')
  const filters: Filters = {
    bortle: BORTLES.includes(bortle as never) ? bortle : null,
    dist: DISTANCES.includes(dist as never) ? dist! : DEFAULT_DISTANCE,
    kinds: KINDS.filter((k) => params.get('kind')?.split(',').includes(k)),
    free: params.get('free') === '1',
    parking: params.get('parking') === 'yes',
    cell: params.get('cell') === 'yes',
    carriers: params.get('carrier')?.split(',').filter(Boolean) ?? [],
    tested: params.get('tested') === '1',
    saved: params.get('saved') === '1',
  }
  const clear = () => patch({ bortle: null, dist: null, kind: null, free: null, parking: null, cell: null, carrier: null, tested: null, saved: null })
  return { filters, set: patch, clear }
}

type Setter = ReturnType<typeof useFilters>['set']

/** How many filters are on; the default distance is not one. */
export const activeCount = (f: Filters) =>
  Number(!!f.bortle) + Number(f.dist !== DEFAULT_DISTANCE) + Number(f.kinds.length > 0) + Number(f.free) + Number(f.parking) + Number(f.cell) + Number(f.carriers.length > 0) + Number(!!f.tested) + Number(f.saved)

export function FiltersButton({ filters, open, onClick }: { filters: Filters; open: boolean; onClick: () => void }) {
  const n = activeCount(filters)
  const text = n ? `Filters · ${n}` : 'Filters'
  return (
    <button className="filters-btn" aria-expanded={open} aria-label={text} onClick={onClick}>
      <Sliders size={18} /><span className="filters-text">{text}</span>{n > 0 && <span className="filters-badge" aria-hidden="true">{n}</span>}
    </button>
  )
}

/**
 * A dropdown of checkboxes for carriers. "Any predicted carrier" stands alone; picking a carrier clears it, and the
 * reverse. Closes on Escape or a click outside.
 */
function CarrierSelect({ carriers, value, onChange }: { carriers: string[]; value: string[]; onChange: (next: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const listId = useId()
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true) }
  }, [open])
  const pick = (name: string) => {
    if (name === 'any') return onChange(value.includes('any') ? [] : ['any'])
    const rest = value.filter((v) => v !== 'any')
    onChange(rest.includes(name) ? rest.filter((v) => v !== name) : [...rest, name])
  }
  const summary = !value.length ? 'All spots' : value.includes('any') ? 'Any predicted carrier'
    : value.length <= 2 ? value.join(', ') : `${value.length} carriers`
  const options = [['any', 'Any predicted carrier'], ...carriers.map((c) => [c, c])]
  return (
    <div className="multi" ref={ref}>
      <button type="button" className="multi-btn" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-label={`Predicted outdoor coverage: ${summary}`} onClick={() => setOpen(!open)}>
        <span>{summary}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      </button>
      {open && (
        <ul className="multi-list" role="listbox" id={listId} aria-label="Predicted outdoor coverage" aria-multiselectable="true">
          {options.map(([v, label]) => {
            const on = value.includes(v)
            return (
              <li key={v} role="option" aria-selected={on} tabIndex={0} onClick={() => pick(v)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(v) } }}>
                <span className="multi-box" aria-hidden="true">{on && '✓'}</span>{label}
              </li>
            )
          })}
          {value.length > 0 && <li className="multi-clear"><button type="button" className="btn-link" onClick={() => onChange([])}>Clear</button></li>}
        </ul>
      )}
    </div>
  )
}

/** Expands down from the bar (a bottom sheet on a phone). `count` is how many Spots the list would show. */
export function FilterPanel({ filters, set, clear, count, carriers, onDone }: { filters: Filters; carriers: string[]; set: Setter; clear: () => void; count: number | null; onDone: () => void }) {
  const { requireLogin } = useSession()
  const { origin } = useOrigin()
  const toggle = (key: 'parking' | 'cell', on: boolean) => set({ [key]: on ? null : 'yes' })
  const toggleKind = (k: SpotKind) => {
    const next = filters.kinds.includes(k) ? filters.kinds.filter((x) => x !== k) : [...filters.kinds, k]
    set({ kind: next.length ? KINDS.filter((x) => next.includes(x)).join(',') : null })
  }
  return (
    <div className="filter-panel" role="group" aria-label="Filters">
      <div className="fp-head">
        <span className="grabber" aria-hidden="true" />
        <h2>Filters</h2>
        <button className="fp-close" aria-label="Close filters" onClick={onDone}><Close size={18} /></button>
      </div>
      <div className="fp-row">
        <h2>Estimated Bortle</h2>
        <div className="seg" role="group" aria-label="Estimated Bortle">
          <button aria-pressed={!filters.bortle} onClick={() => set({ bortle: null })}>Any Bortle</button>
          {BORTLES.map((b) => (
            <button key={b} aria-pressed={filters.bortle === b} onClick={() => set({ bortle: b })}>≤ {b}</button>
          ))}
        </div>
      </div>
      <div className="fp-row">
        <h2>Type of spot</h2>
        <div className="fp-chips" role="group" aria-label="Type of spot">
          {KINDS.map((k) => (
            <button key={k} className="chip" aria-pressed={filters.kinds.includes(k)} onClick={() => toggleKind(k)}>{KIND_LABEL[k]}</button>
          ))}
        </div>
      </div>
      <div className="fp-row">
        <h2>Good to know</h2>
        <div className="fp-chips">
          <button className="chip" aria-pressed={filters.parking} onClick={() => toggle('parking', filters.parking)}><span className="glyph" aria-hidden="true">P</span>Overnight parking</button>
          <button title="Positive site report" className="chip" aria-pressed={filters.cell} onClick={() => toggle('cell', filters.cell)}><Signal size={16} />Cell service</button>
          <button title="Entry confirmed free by the operator" className="chip" aria-pressed={filters.free} onClick={() => set({ free: filters.free ? null : '1' })}>Free entry</button>
        </div>
      </div>
      <div className="fp-row">
        <h2>Cell coverage evidence</h2>
        <p className="fp-note">Predicted outdoor coverage from FCC maps, and mobile speed tests near the site.</p>
        <div className="fp-chips">
          <CarrierSelect carriers={carriers} value={filters.carriers} onChange={(next) => set({ carrier: next.length ? next.join(',') : null })} />
          <button className="chip" aria-pressed={!!filters.tested} onClick={() => set({ tested: filters.tested ? null : '1' })}>Nearby mobile test</button>
        </div>
      </div>
      <div className="fp-row">
        <h2>Distance</h2>
        <p className="fp-note">Straight-line miles from {origin.label}. Once you move the map, the list shows the spots in view instead.</p>
        <label>
          <span className="sr-only">Distance</span>
          <select aria-label="Distance" value={filters.dist} onChange={(e) => set({ dist: e.target.value === DEFAULT_DISTANCE ? null : e.target.value })}>
            <option value="50">Within 50 mi</option>
            <option value="100">Within 100 mi</option>
            <option value="150">Within 150 mi</option>
            <option value="any">Any distance</option>
          </select>
        </label>
      </div>
      <div className="fp-row">
        <h2>Your list</h2>
        <button
          className="chip"
          aria-pressed={filters.saved}
          onClick={() => filters.saved ? set({ saved: null }) : requireLogin('Log in to see your saved spots.', () => set({ saved: '1' }))}
        >
          <Heart size={16} filled={filters.saved} /> Saved only
        </button>
      </div>
      <div className="fp-foot">
        <button className="btn-link" onClick={clear}>Clear all</button>
        <button className="btn btn-primary" onClick={onDone}>{count === null ? 'Show spots' : `Show ${count} ${count === 1 ? 'spot' : 'spots'}`}</button>
      </div>
    </div>
  )
}
