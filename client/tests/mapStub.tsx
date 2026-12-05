import SpotPeek from '../src/components/SpotPeek'
import type { SpotMapProps } from '../src/components/SpotMap'
import { useOrigin } from '../src/state/origin'

/** Stands in for Leaflet: one button per pin (the first 200, as thousands of buttons make jsdom slow), a button that moves the map, and the expand button. */
export default function SpotMapStub({ center, spots, selectedId, highlightId, onHover, onSelect, onMove, expanded, onToggleExpand, popup = true, onMapClick }: SpotMapProps) {
  const selected = spots.find((s) => s.id === selectedId)
  const { here } = useOrigin()
  return (
    <div data-testid="map" data-center={center.join(',')}>
      {here && <span role="img" aria-label="Your location" data-at={`${here.lat},${here.lng}`} />}
      {!onMapClick && spots.slice(0, 200).map((s) => (
        <button key={s.id} aria-label={`Pin ${s.name}`} aria-current={s.id === highlightId || s.id === selectedId || undefined} onClick={() => onSelect?.(s.id)} onMouseEnter={() => onHover?.(s.id)} onMouseLeave={() => onHover?.(null)}>B{s.estimatedBortle}</button>
      ))}
      {onMapClick && <button aria-label="Drop a pin on the map" onClick={() => onMapClick(40.381, -87.961)} />}
      {onMove && <button aria-label="Move the map" onClick={() => onMove({ south: 39.5, west: -88.8, north: 39.6, east: -88.5 })} />}
      {onMove && <button aria-label="Move the map to Lake Cumberland" onClick={() => onMove({ south: 36.7, west: -85.2, north: 37.2, east: -84.5 })} />}
      {onToggleExpand && <button aria-label={expanded ? 'Show list' : 'Expand map'} onClick={onToggleExpand} />}
      {popup && selected && <SpotPeek spot={selected} />}
    </div>
  )
}
