import SpotPeek from '../src/components/SpotPeek'
import type { SpotMapProps } from '../src/components/SpotMap'

export default function SpotMapStub({ center, spots, selectedId, onSelect, popup = true }: SpotMapProps) {
  const selected = spots.find((s) => s.id === selectedId)
  return (
    <div data-testid="map" data-center={center.join(',')}>
      {spots.map((s) => (
        <button key={s.id} aria-label={`Pin ${s.name}`} onClick={() => onSelect?.(s.id)}>B{s.estimatedBortle}</button>
      ))}
      {popup && selected && <SpotPeek spot={selected} />}
    </div>
  )
}
