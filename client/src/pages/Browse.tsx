import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { listSpots, type ListSpotsResponse } from '../api'
import BottomSheet, { type Snap } from '../components/BottomSheet'
import { SearchBar, ThemeToggle } from '../components/Bars'
import { FilterPanel, FiltersButton, useFilters } from '../components/FilterBar'
import SpotCard from '../components/SpotCard'
import SpotMap, { type Bounds } from '../components/SpotMap'
import SpotPeek from '../components/SpotPeek'
import { useIsMobile } from '../lib/useIsMobile'
import { covers, inBounds, milesBetween, viewCircle, type Circle } from '../lib/mapBounds'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const PAGE = 30
/** How long the map rests before Browse asks the server for the Spots in view. */
export const MOVE_DEBOUNCE_MS = 400


const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function Browse() {
  const { filters, set, clear } = useFilters()
  const { origin } = useOrigin()
  const { version } = useSession()
  const isMobile = useIsMobile()
  const [result, setResult] = useState<ListSpotsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [shown, setShown] = useState(PAGE)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Which Spot the pointer is on, and where: a pin on the map scrolls the list to its card, a card brings its pin into view.
  const [hover, setHover] = useState<{ id: string; from: 'map' | 'list' } | null>(null)
  const hoverId = hover?.id ?? null
  const hoverFromMap = useCallback((id: string | null) => setHover(id ? { id, from: 'map' } : null), [])
  const hoverFromList = useCallback((id: string | null) => setHover(id ? { id, from: 'list' } : null), [])
  const [listOpen, setListOpen] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [snap, setSnap] = useState<Snap>('half')
  // Once the person moves the map, the list shows the Spots in view (as on Airbnb) until a new start point.
  const [area, setArea] = useState<Bounds | null>(null)
  // The circle last asked of the server for the map area. It trails the map by MOVE_DEBOUNCE_MS, so a run of pans
  // and zooms makes one request, and it is padded so a small pan or a zoom in needs none.
  const [loaded, setLoaded] = useState<Circle | null>(null)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!area) return
    const t = setTimeout(() => setLoaded((prev) => (prev && covers(prev, viewCircle(area)) ? prev : viewCircle(area, 1.5))), MOVE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [area])

  const { bortle, dist, parking, cell, saved, free } = filters
  const kind = filters.kinds.join(',') // a string, so the fetch below does not re-run on every render
  useEffect(() => {
    const ctl = new AbortController()
    setFailed(false)
    setLoading(true)
    listSpots(
      {
        // The map area is its own place filter, so the distance filter (from the start point) sits out while it is on.
        ...(loaded
          ? { lat: loaded.lat, lng: loaded.lng, maxDistanceMi: loaded.radiusMi }
          : { lat: origin.lat, lng: origin.lng, maxDistanceMi: dist === 'any' ? undefined : Number(dist) }),
        maxBortle: bortle ? Number(bortle) : undefined,
        kind: kind || undefined,
        free: free ? true : undefined,
        overnightParking: parking ? 'yes' : undefined,
        cellService: cell ? 'yes' : undefined,
        saved: saved ? true : undefined,
      },
      ctl.signal,
    )
      .then((r) => {
        // The server measured from the map's center; cards still say how far each Spot is from the start point.
        if (loaded) {
          r = {
            ...r,
            spots: r.spots
              .map((s) => ({ ...s, distanceMi: Math.round(milesBetween(origin, s)) }))
              .sort((a, b) => a.estimatedBortle - b.estimatedBortle || a.distanceMi - b.distanceMi),
          }
        }
        setResult(r)
        setShown(PAGE)
        setLoading(false)
      })
      .catch((e) => { if (!ctl.signal.aborted) { console.error(e); setFailed(true); setLoading(false) } })
    return () => ctl.abort()
  }, [origin, loaded, dist, bortle, kind, free, parking, cell, saved, version])

  // A new start point (a town, "Use my location") returns to the distance list.
  useEffect(() => { setArea(null); setLoaded(null) }, [origin])

  useEffect(() => {
    if (!filtersOpen) return
    const close = () => setFiltersOpen(false)
    const away = (e: MouseEvent) => !barRef.current?.contains(e.target as Node) && close()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [filtersOpen])

  const carrierKey = filters.carriers.join(',') // a string, so the memos below see a change only when the pick changes
  const center = useMemo<[number, number]>(() => [origin.lat, origin.lng], [origin])
  const carriers = useMemo(() => {
    const names = new Set(result?.spots.flatMap(s => s.evidence?.carriers ?? []))
    for (const c of carrierKey.split(',')) if (c && c !== 'any') names.add(c)
    return [...names].sort()
  }, [result, carrierKey])
  const matching = useMemo(() => result?.spots.filter(s => {
    if (filters.tested && !s.evidence?.nearbyTests) return false
    const picked = carrierKey ? carrierKey.split(',') : []
    if (!picked.length) return true
    const carriers = s.evidence?.carriers ?? []
    return picked.includes('any') ? carriers.length > 0 : picked.some((c) => carriers.includes(c))
  }), [result, carrierKey, filters.tested])
  const spots = useMemo(() => area ? matching?.filter(s => inBounds(s, area)) : matching, [matching, area])
  const selected = useMemo(() => spots?.find((s) => s.id === selectedId) ?? null, [spots, selectedId])
  const hidden = [
    parking && result?.hiddenUnknown.overnightParking ? `${result.hiddenUnknown.overnightParking} more with unknown Overnight parking` : null,
    cell && result?.hiddenUnknown.cellService ? `${result.hiddenUnknown.cellService} more with unknown Cell service` : null,
  ].filter(Boolean)
  // In the map area the list is "what is in view", but cards still measure from the start point, so the count line says so.
  const countText = spots ? (area ? `${plural(spots.length, 'spot', 'spots')} · distances from ${origin.label}` : `${spots.length} dark-sky ${spots.length === 1 ? 'spot' : 'spots'}`) : ''
  // A pin under the pointer scrolls the list to its card, showing more of the list first when the card is past the page.
  const scrollToId = hover?.from === 'map' && !isMobile ? hover.id : null
  const hoverIndex = scrollToId && spots ? spots.findIndex((s) => s.id === scrollToId) : -1
  useEffect(() => {
    if (hoverIndex < 0) return
    if (hoverIndex >= shown) { setShown(Math.ceil((hoverIndex + 1) / PAGE) * PAGE); return }
    const timer = setTimeout(() => {
      const card = document.querySelector(`.list-pane [data-spot-id="${CSS.escape(scrollToId!)}"]`)
      card?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    }, 120) // a pointer passing over pins on its way somewhere does not scroll the list
    return () => clearTimeout(timer)
  }, [scrollToId, hoverIndex, shown])
  const revealSpot = useMemo(() => {
    if (hover?.from !== 'list') return null
    const s = spots?.find((x) => x.id === hover.id)
    return s ? [s.lat, s.lng] as [number, number] : null
  }, [hover, spots])

  const select = (id: string | null) => {
    setSelectedId(id)
    if (id && isMobile) setSnap('peek') // so the peek card is not hidden behind the list
  }

  const listBody = (
    <>
      {!area && !filters.carriers.length && !filters.tested && hidden.length > 0 && <p className="hidden-note">Hidden: {hidden.join(' and ')}.</p>}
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
          <ul className="grid" data-loading={loading || undefined}>{spots.slice(0, shown).map((s, i) => <SpotCard key={s.id} spot={s} index={i % PAGE} onHover={hoverFromList} highlighted={s.id === hoverId} />)}</ul>
          {shown < spots.length && (
            <button className="btn btn-outline more" onClick={() => setShown((n) => n + PAGE)}>Show more</button>
          )}
        </>
      )}
      {!spots && !failed && <p className="loading">Loading spots…</p>}
    </>
  )
  const heading = <h1 key={area ? 'area' : 'start'}>{area ? 'Darkest first · in this map area' : `Darkest first · distances from ${origin.label}`}</h1>
  const count = <p className="list-count" aria-live="polite"><span key={countText}>{countText}</span></p>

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
          onHover={hoverFromMap}
          reveal={revealSpot}
          loading={loading && !!result} // the first load says so in the list instead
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
