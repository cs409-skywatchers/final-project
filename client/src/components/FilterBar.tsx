import { useParamUpdater } from '../lib/useParamUpdater'
import { useSession } from '../state/session'
import { Heart, Signal } from './Icons'

export const BORTLES = ['3', '4', '5'] as const
export const DISTANCES = ['50', '100', '150', 'any'] as const
export const DEFAULT_DISTANCE = '100'

export interface Filters {
  bortle: string | null
  dist: string
  parking: boolean
  cell: boolean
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
    saved: params.get('saved') === '1',
  }
  const clear = () => patch({ bortle: null, dist: null, parking: null, cell: null, saved: null })
  return { filters, set: patch, clear }
}

export default function FilterBar({ filters, set, count }: { filters: Filters; set: ReturnType<typeof useFilters>['set']; count: number | null }) {
  const { requireLogin } = useSession()
  const toggle = (key: 'parking' | 'cell', on: boolean) => set({ [key]: on ? null : 'yes' })
  return (
    <div className="filters" role="group" aria-label="Filters">
      <div className="seg" role="group" aria-label="Estimated Bortle">
        <button aria-pressed={!filters.bortle} onClick={() => set({ bortle: null })}>Any Bortle</button>
        {BORTLES.map((b) => (
          <button key={b} aria-pressed={filters.bortle === b} onClick={() => set({ bortle: b })}>≤ {b}</button>
        ))}
      </div>
      <button className="chip" aria-pressed={filters.parking} onClick={() => toggle('parking', filters.parking)}><span className="glyph" aria-hidden="true">P</span>Overnight parking</button>
      <button className="chip" aria-pressed={filters.cell} onClick={() => toggle('cell', filters.cell)}><Signal size={16} />Cell service</button>
      <label className="chip">
        <span className="sr-only">Distance</span>
        <select aria-label="Distance" value={filters.dist} onChange={(e) => set({ dist: e.target.value === DEFAULT_DISTANCE ? null : e.target.value })}>
          <option value="50">Within 50 mi</option>
          <option value="100">Within 100 mi</option>
          <option value="150">Within 150 mi</option>
          <option value="any">Any distance</option>
        </select>
      </label>
      <button
        className="chip"
        aria-pressed={filters.saved}
        onClick={() => filters.saved ? set({ saved: null }) : requireLogin('Log in to see your saved spots.', () => set({ saved: '1' }))}
      >
        <Heart size={16} filled={filters.saved} /> Saved only
      </button>
      <span className="count" aria-live="polite">{count === null ? '' : `${count} dark-sky ${count === 1 ? 'spot' : 'spots'}`}</span>
    </div>
  )
}
