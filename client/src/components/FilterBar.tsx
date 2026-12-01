import { useParamUpdater } from '../lib/useParamUpdater'
import { useSession } from '../state/session'
import { Heart, Signal, Sliders, Close } from './Icons'

export const BORTLES = ['3', '4', '5'] as const
export const DISTANCES = ['50', '100', '150', 'any'] as const
export const DEFAULT_DISTANCE = '100'

export interface Filters {
  bortle: string | null
  dist: string
  parking: boolean
  cell: boolean
  carrier?: string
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
    parking: params.get('parking') === 'yes',
    cell: params.get('cell') === 'yes',
    carrier: params.get('carrier') || undefined,
    tested: params.get('tested') === '1',
    saved: params.get('saved') === '1',
  }
  const clear = () => patch({ bortle: null, dist: null, parking: null, cell: null, carrier: null, tested: null, saved: null })
  return { filters, set: patch, clear }
}

type Setter = ReturnType<typeof useFilters>['set']

/** How many filters are on; the default distance is not one. */
export const activeCount = (f: Filters) =>
  Number(!!f.bortle) + Number(f.dist !== DEFAULT_DISTANCE) + Number(f.parking) + Number(f.cell) + Number(!!f.carrier) + Number(!!f.tested) + Number(f.saved)

export function FiltersButton({ filters, open, onClick }: { filters: Filters; open: boolean; onClick: () => void }) {
  const n = activeCount(filters)
  const text = n ? `Filters · ${n}` : 'Filters'
  return (
    <button className="filters-btn" aria-expanded={open} aria-label={text} onClick={onClick}>
      <Sliders size={18} /><span className="filters-text">{text}</span>{n > 0 && <span className="filters-badge" aria-hidden="true">{n}</span>}
    </button>
  )
}

/** Expands down from the bar (a bottom sheet on a phone). `count` is how many Spots the list would show. */
export function FilterPanel({ filters, set, clear, count, carriers, onDone }: { filters: Filters; carriers: string[]; set: Setter; clear: () => void; count: number | null; onDone: () => void }) {
  const { requireLogin } = useSession()
  const toggle = (key: 'parking' | 'cell', on: boolean) => set({ [key]: on ? null : 'yes' })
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
        <h2>Good to know</h2>
        <div className="fp-chips">
          <button className="chip" aria-pressed={filters.parking} onClick={() => toggle('parking', filters.parking)}><span className="glyph" aria-hidden="true">P</span>Overnight parking</button>
          <button title="Positive site report" className="chip" aria-pressed={filters.cell} onClick={() => toggle('cell', filters.cell)}><Signal size={16} />Cell service</button>
        </div>
      </div>
      <div className="fp-row">
        <h2>Cell coverage evidence</h2>
        <label>Predicted outdoor coverage
          <select aria-label="Predicted outdoor coverage" value={filters.carrier ?? ''} onChange={e => set({ carrier: e.target.value || null })}>
            <option value="">All spots</option>
            <option value="any">Any predicted carrier</option>
            {carriers.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button className="chip" aria-pressed={!!filters.tested} onClick={() => set({ tested: filters.tested ? null : '1' })}>Nearby mobile test</button>
      </div>
      <div className="fp-row">
        <h2>Distance</h2>
        <label className="chip">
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
