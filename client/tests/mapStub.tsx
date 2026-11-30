import SpotPeek from '../src/components/SpotPeek'
import type { SpotMapProps } from '../src/components/SpotMap'

export default function SpotMapStub({ center, spots, selectedId, onSelect, popup = true, onMapClick }: SpotMapProps) {
  const selected = spots.find((s) => s.id === selectedId)
  return (
    <div data-testid="map" data-center={center.join(',')}>
      {!onMapClick && spots.map((s) => (
        <button key={s.id} aria-label={`Pin ${s.name}`} onClick={() => onSelect?.(s.id)}>B{s.estimatedBortle}</button>
      ))}
      {onMapClick && <button aria-label="Drop a pin on the map" onClick={() => onMapClick(40.381, -87.961)} />}
      {popup && selected && <SpotPeek spot={selected} />}
    </div>
  )
}
