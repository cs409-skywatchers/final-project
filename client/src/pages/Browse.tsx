import { useEffect, useMemo, useState } from 'react'
import { listSpots, type ListSpotsResponse } from '../api'
import FilterBar, { useFilters } from '../components/FilterBar'
import SpotCard from '../components/SpotCard'
import SpotMap from '../components/SpotMap'
import SpotPeek from '../components/SpotPeek'
import { List, MapIcon } from '../components/Icons'
import { useIsMobile } from '../lib/useIsMobile'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const PAGE = 30
// Central Illinois: the map opens here whatever the starting point.
const ILLINOIS: [number, number] = [40.1, -88.6]

export default function Browse() {
  const { filters, set, clear } = useFilters()
  const { origin } = useOrigin()
  const { version } = useSession()
  const isMobile = useIsMobile()
  const [result, setResult] = useState<ListSpotsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [view, setView] = useState<'list' | 'map'>('list')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { bortle, dist, parking, cell, saved } = filters
  useEffect(() => {
    const ctl = new AbortController()
    setFailed(false)
    listSpots(
      {
        lat: origin.lat, lng: origin.lng,
        maxDistanceMi: dist === 'any' ? undefined : Number(dist),
        maxBortle: bortle ? Number(bortle) : undefined,
        overnightParking: parking ? 'yes' : undefined,
        cellService: cell ? 'yes' : undefined,
        saved: saved ? true : undefined,
      },
      ctl.signal,
    )
      .then((r) => { setResult(r); setShown(PAGE) })
      .catch((e) => { if (!ctl.signal.aborted) { console.error(e); setFailed(true) } })
    return () => ctl.abort()
  }, [origin, dist, bortle, parking, cell, saved, version])

  const spots = result?.spots
  const selected = useMemo(() => spots?.find((s) => s.id === selectedId) ?? null, [spots, selectedId])
  const hidden = [
    parking && result?.hiddenUnknown.overnightParking ? `${result.hiddenUnknown.overnightParking} more with unknown Overnight parking` : null,
    cell && result?.hiddenUnknown.cellService ? `${result.hiddenUnknown.cellService} more with unknown Cell service` : null,
  ].filter(Boolean)
  const countText = spots ? `${spots.length} dark-sky ${spots.length === 1 ? 'spot' : 'spots'}` : ''

  return (
    <>
      <FilterBar filters={filters} set={set} count={spots?.length ?? null} />
      {isMobile && <p className="mobile-count">{countText} · darkest first</p>}
      {hidden.length > 0 && <p className="hidden-note">Hidden: {hidden.join(' and ')}.</p>}
      <div className="browse" data-view={view}>
        <section className="list-pane" aria-label="Spots">
          <h1>Darkest first · distances from {origin.label}</h1>
          {failed && <div className="empty"><h2>Spots did not load</h2><p>Check your connection and try again.</p></div>}
          {spots && spots.length === 0 && (
            <div className="empty">
              <h2>No exact matches</h2>
              <p>Try a wider distance or fewer filters.</p>
              <button className="btn btn-outline" onClick={clear}>Clear filters</button>
            </div>
          )}
          {spots && spots.length > 0 && (
            <>
              <ul className="grid">{spots.slice(0, shown).map((s) => <SpotCard key={s.id} spot={s} />)}</ul>
              {shown < spots.length && (
                <button className="btn btn-outline more" onClick={() => setShown((n) => n + PAGE)}>Show more</button>
              )}
            </>
          )}
          {!spots && !failed && <p className="loading">Loading spots…</p>}
        </section>
        <section className="map-pane" aria-label="Map">
          <SpotMap
            spots={spots ?? []}
            center={ILLINOIS}
            zoom={8}
            selectedId={selectedId}
            onSelect={setSelectedId}
            popup={!isMobile}
            visible={!isMobile || view === 'map'}
          />
          {isMobile && selected && (
            <div className="bottom-card"><SpotPeek spot={selected} /></div>
          )}
        </section>
      </div>
      {isMobile && (
        <button className="view-toggle" onClick={() => setView(view === 'list' ? 'map' : 'list')}>
          {view === 'list' ? <><MapIcon size={18} /> Map</> : <><List size={18} /> List</>}
        </button>
      )}
    </>
  )
}
