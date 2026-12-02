import { useEffect, useMemo, useRef, useState } from 'react'
import { listSpots, type ListSpotsResponse } from '../api'
import BottomSheet, { type Snap } from '../components/BottomSheet'
import { SearchBar, ThemeToggle } from '../components/Bars'
import { FilterPanel, FiltersButton, useFilters } from '../components/FilterBar'
import SpotCard from '../components/SpotCard'
import SpotMap, { type Bounds } from '../components/SpotMap'
import SpotPeek from '../components/SpotPeek'
import { useIsMobile } from '../lib/useIsMobile'
import { inBounds } from '../lib/mapBounds'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const PAGE = 30


const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function Browse() {
  const { filters, set, clear } = useFilters()
  const { origin } = useOrigin()
  const { version } = useSession()
  const isMobile = useIsMobile()
  const [result, setResult] = useState<ListSpotsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [snap, setSnap] = useState<Snap>('half')
  // Once the person moves the map, the list shows the Spots in view (as on Airbnb) until a new start point.
  const [area, setArea] = useState<Bounds | null>(null)
  const barRef = useRef<HTMLDivElement>(null)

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

  // A new start point (a town, "Use my location") returns to the distance list.
  useEffect(() => { setArea(null) }, [origin])

  useEffect(() => {
    if (!filtersOpen) return
    const close = () => setFiltersOpen(false)
    const away = (e: MouseEvent) => !barRef.current?.contains(e.target as Node) && close()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [filtersOpen])

  const center = useMemo<[number, number]>(() => [origin.lat, origin.lng], [origin])
  const carriers = useMemo(() => {
    const names = new Set(result?.spots.flatMap(s => s.evidence?.carriers ?? []))
    if (filters.carrier && filters.carrier !== 'any') names.add(filters.carrier)
    return [...names].sort()
  }, [result, filters.carrier])
  const matching = useMemo(() => result?.spots.filter(s => {
    if (filters.tested && !s.evidence?.nearbyTests) return false
    if (!filters.carrier) return true
    const carriers = s.evidence?.carriers ?? []
    return filters.carrier === 'any' ? carriers.length > 0 : carriers.includes(filters.carrier)
  }), [result, filters.carrier, filters.tested])
  const spots = useMemo(() => area ? matching?.filter(s => inBounds(s, area)) : matching, [matching, area])
  const selected = useMemo(() => spots?.find((s) => s.id === selectedId) ?? null, [spots, selectedId])
  const hidden = [
    parking && result?.hiddenUnknown.overnightParking ? `${result.hiddenUnknown.overnightParking} more with unknown Overnight parking` : null,
    cell && result?.hiddenUnknown.cellService ? `${result.hiddenUnknown.cellService} more with unknown Cell service` : null,
  ].filter(Boolean)
  const countText = spots ? (area ? `${plural(spots.length, 'spot', 'spots')} in map area` : `${spots.length} dark-sky ${spots.length === 1 ? 'spot' : 'spots'}`) : ''
  const select = (id: string | null) => {
    setSelectedId(id)
    if (id && isMobile) setSnap('peek') // so the peek card is not hidden behind the list
  }

  const listBody = (
    <>
      {!area && !filters.carrier && !filters.tested && hidden.length > 0 && <p className="hidden-note">Hidden: {hidden.join(' and ')}.</p>}
      {failed && <div className="empty"><h2>Spots did not load</h2><p>Check your connection and try again.</p></div>}
      {spots && spots.length === 0 && (
        <div className="empty">
          <h2>No exact matches</h2>
          <p>{area ? 'Try moving the map, or fewer filters.' : 'Try a wider distance or fewer filters.'}</p>
          <button className="btn btn-outline" onClick={clear}>Clear filters</button>
        </div>
      )}
      {spots && spots.length > 0 && (
        <>
          <ul className="grid">{spots.slice(0, shown).map((s) => <SpotCard key={s.id} spot={s} onHover={setHoverId} />)}</ul>
          {shown < spots.length && (
            <button className="btn btn-outline more" onClick={() => setShown((n) => n + PAGE)}>Show more</button>
          )}
        </>
      )}
      {!spots && !failed && <p className="loading">Loading spots…</p>}
    </>
  )
  const heading = <h1>Darkest first · distances from {origin.label}</h1>
  const count = <p className="list-count" aria-live="polite">{countText}</p>

  return (
    <div className="browse" data-list={listOpen || isMobile ? 'open' : 'hidden'}>
      <div className="bar-wrap" ref={barRef}>
        <SearchBar>
          <FiltersButton filters={filters} open={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} />
        </SearchBar>
        {filtersOpen && (
          <FilterPanel carriers={carriers} filters={filters} set={set} clear={clear} count={spots?.length ?? null} onDone={() => setFiltersOpen(false)} />
        )}
      </div>
      {isMobile && filtersOpen && <div className="scrim" onClick={() => setFiltersOpen(false)} />}
      {isMobile && <ThemeToggle className="float-round" />}
      {!isMobile && listOpen && (
        <section className="list-pane" aria-label="Spots">
          {heading}
          {count}
          {listBody}
        </section>
      )}
      <section className="map-pane" aria-label="Map">
        <SpotMap
          spots={matching ?? []} // every match, so pins wait just past the edges as you pan
          center={center}
          zoom={8}
          selectedId={selectedId}
          highlightId={hoverId}
          onSelect={select}
          onMove={setArea}
          popup={!isMobile}
          expanded={!listOpen}
          onToggleExpand={isMobile ? undefined : () => setListOpen(!listOpen)}
        />
        {isMobile && selected && <div className="bottom-card"><SpotPeek spot={selected} /></div>}
      </section>
      {isMobile && (
        <BottomSheet snap={snap} onSnap={setSnap} title={count}>
          {heading}
          {listBody}
        </BottomSheet>
      )}
    </div>
  )
}
