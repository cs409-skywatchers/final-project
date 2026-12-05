import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { Circle, ImageOverlay, MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import type { SpotSummary } from '../api'
import { useOrigin } from '../state/origin'
import { useTheme } from '../state/theme'
import { Expand, Layers, List, ZoomIn, ZoomOut } from './Icons'
import SpotPeek from './SpotPeek'
import layers from '../../../skywindow-map/data/layers.json'

const rasterUrls = import.meta.glob<string>('../../../skywindow-map/data/bortle-*.png', { eager: true, query: '?url', import: 'default' })
const { estimatedBortle, modeledZenithSkyglow } = layers

// Leaflet tiles repeat horizontally. Put markers and the regional images in the visible world copy.
const nearestLongitude = (lng: number, center: number) => lng + 360 * Math.round((center - lng) / 360)

function TrackLongitude({ onChange }: { onChange: (lng: number) => void }) {
  useMapEvents({ moveend: e => onChange(e.target.getCenter().lng) })
  return null
}


/** What the map shows, in degrees. */
export interface Bounds { south: number; west: number; north: number; east: number }

export interface SpotMapProps {
  spots: SpotSummary[]
  center: [number, number]
  zoom?: number
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** Desktop shows the selected Spot in a popup; a phone shows it in a bottom card instead. */
  popup?: boolean
  /** The full Browse map has the skyglow toggle and legend; the Spot page mini-map does not. */
  controls?: boolean
  /** False while the map's pane is hidden (phone list view); Leaflet is told to re-measure when it shows. */
  visible?: boolean
  /** The Add a spot picker: a click on the map reports where, `pin` is the dropped pin, and listed Spots draw as dots. */
  onMapClick?: (lat: number, lng: number) => void
  pin?: [number, number] | null
  /** Called when a person pans or zooms the map (not when the start point moves it), with what it now shows. */
  onMove?: (bounds: Bounds) => void
  /** The Spot whose pin lifts and comes to the front (or whose cluster lifts): the card the pointer is on. */
  highlightId?: string | null
  /** Called with a Spot's id when the pointer enters its pin, and null when it leaves, so the list can light the card. */
  onHover?: (id: string | null) => void
  /** A Spot to bring into view (the card the pointer rests on): the map pans to it when it is off screen. Not a move by the person. */
  reveal?: [number, number] | null
  /** True while Browse is fetching Spots for the view: a slim bar runs along the top of the map. */
  loading?: boolean
  /** Browse shows an expand button that hides the list. */
  expanded?: boolean
  onToggleExpand?: () => void
}

// Lorenz 2025 atlas tiles, settings from skywindow-map/data/layers.json (modeledZenithSkyglow).
const SKYGLOW = modeledZenithSkyglow.tiles
const CARTO_KEY = import.meta.env.VITE_CARTO_API_KEY as string | undefined
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
// CARTO's Positron and Dark Matter need an API key; without one, Esri's gray canvases work out of the box.
const BASEMAP = CARTO_KEY
  ? {
      url: (theme: 'light' | 'dark') => `https://{s}.basemaps.cartocdn.com/${theme === 'dark' ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png?api_key=${CARTO_KEY}`,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }
  : {
      url: (theme: 'light' | 'dark') => `${ESRI}/World_${theme === 'dark' ? 'Dark' : 'Light'}_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    }

// One icon per look, so a hover does not rebuild every pin.
const pinIcons = new Map<string, L.DivIcon>()
const pinIcon = (s: SpotSummary, selected: boolean, hover: boolean) => {
  const key = `${s.estimatedBortle}${selected}${hover}`
  if (!pinIcons.has(key)) {
    pinIcons.set(key, L.divIcon({
      className: 'pin-wrap',
      html: `<div class="pin${selected || hover ? ' is-selected' : ''}${hover ? ' is-hover' : ''}">B${s.estimatedBortle}</div>`,
      iconSize: [52, 28],
      iconAnchor: [26, 14],
    }))
  }
  return pinIcons.get(key)!
}

/** How long a pin or cluster that left the results takes to fade out (see .is-ghost). */
const LEAVE_MS = 220

const clusterIcon = (cluster: { getChildCount(): number }) =>
  L.divIcon({ className: 'pin-wrap', html: `<div class="cluster">${cluster.getChildCount()}</div>`, iconSize: [40, 40] })

/**
 * Puts the map on the start point (flying there when it changes), and reports moves a person makes. A move the map
 * makes itself is not one; it lasts until its moveend, or until the person grabs the map mid-flight.
 */
function Recenter({ center, zoom, onMove, reveal }: { center: [number, number]; zoom: number; onMove?: (bounds: Bounds) => void; reveal?: [number, number] | null }) {
  const map = useMap()
  const programmatic = useRef(false)
  const byPerson = useRef(false)
  const placed = useRef(false)
  useMapEvents({
    movestart: () => { byPerson.current = !programmatic.current },
    dragstart: () => { programmatic.current = false; byPerson.current = true },
    moveend: () => {
      if (!byPerson.current) { programmatic.current = false; return }
      byPerson.current = false
      const b = map.getBounds()
      onMove?.({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
    },
  })
  useEffect(() => {
    programmatic.current = true
    // A hidden tab runs no animation frames, so a flight there would stall until the tab shows; jump instead.
    const still = !placed.current || document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    placed.current = true
    if (still) {
      map.setView(center, zoom, { animate: false }) // no animation, so its events all fire inside this call
      programmatic.current = false
    } else {
      map.flyTo(center, zoom, { duration: 0.9 })
    }
  }, [map, center[0], center[1], zoom]) // eslint-disable-line react-hooks/exhaustive-deps
  // A card the pointer rests on brings its pin into view, if it is off screen (or under the edge controls). The pan is the
  // map's own move, so the list keeps what it shows. A pointer sweeping down the list does not drag the map along.
  useEffect(() => {
    if (!reveal) return
    const timer = setTimeout(() => {
      const target = L.latLng(reveal[0], nearestLongitude(reveal[1], map.getCenter().lng))
      if (map.getBounds().pad(-0.12).contains(target)) return
      programmatic.current = true
      map.panTo(target, { animate: true, duration: 0.5 })
    }, 250)
    return () => clearTimeout(timer)
  }, [map, reveal?.[0], reveal?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function ClickToPick({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.wrap().lng) })
  return null
}

/** The person's live location: a blue dot with a soft pulse, and a faint circle for how sure the browser is. */
const hereIcon = L.divIcon({ className: 'pin-wrap', html: '<div class="here-dot" role="img" aria-label="Your location"></div>', iconSize: [18, 18] })

function YouAreHere({ longitude }: { longitude: number }) {
  const { here } = useOrigin()
  if (!here) return null
  const at: [number, number] = [here.lat, nearestLongitude(here.lng, longitude)]
  return (
    <>
      {here.accuracy > 30 && here.accuracy < 5000 && (
        <Circle center={at} radius={here.accuracy} interactive={false}
          pathOptions={{ className: 'here-accuracy', stroke: true, weight: 1, fillOpacity: 0.12, opacity: 0.35 }} />
      )}
      <Marker position={at} icon={hereIcon} interactive={false} keyboard={false} zIndexOffset={-1000} />
    </>
  )
}

const dotIcon = L.divIcon({ className: 'pin-wrap', html: '<div class="dot"></div>', iconSize: [14, 14] })
const dropIcon = L.divIcon({
  className: 'pin-wrap',
  html: '<svg class="drop" width="40" height="52" viewBox="0 0 40 52"><path d="M20 51C20 51 3 31 3 19a17 17 0 0 1 34 0c0 12-17 32-17 32z"/><circle cx="20" cy="19" r="6"/></svg>',
  iconSize: [40, 52], iconAnchor: [20, 51],
})

/** Clicking empty map closes the popup, so it also clears the selection. (A popup `remove` event would fire when the pin's icon is swapped on select.) */
function ClearOnMapClick({ onSelect }: { onSelect?: (id: string | null) => void }) {
  useMapEvents({ click: () => onSelect?.(null) })
  return null
}

function PopupPeek({ spot, onSelect }: { spot: SpotSummary; onSelect?: (id: string | null) => void }) {
  const map = useMap()
  return <SpotPeek spot={spot} onClose={() => { map.closePopup(); onSelect?.(null) }} />
}

/**
 * When the highlighted Spot's pin is folded into a cluster, lifts that cluster instead, so a hovered card always
 * shows where it is. Re-checks after the clusters regroup on a zoom.
 */
/** The parts of Leaflet.markercluster's group LiftCluster uses (the package ships no types for Leaflet's namespace). */
type ClusterGroup = L.FeatureGroup & { getVisibleParent(marker: L.Marker): L.Marker | null }

function LiftCluster({ group, marker }: { group: ClusterGroup | null; marker: L.Marker | undefined }) {
  const map = useMap()
  useEffect(() => {
    if (!group || !marker) return
    let lifted: Element | null = null
    const lift = () => {
      lifted?.classList.remove('is-hover')
      const parent = group.getVisibleParent(marker)
      lifted = parent && parent !== marker ? parent.getElement()?.querySelector('.cluster') ?? null : null
      lifted?.classList.add('is-hover')
    }
    lift()
    group.on('animationend', lift)
    map.on('zoomend moveend', lift)
    return () => {
      lifted?.classList.remove('is-hover')
      group.off('animationend', lift)
      map.off('zoomend moveend', lift)
    }
  }, [map, group, marker])
  return null
}

function Remeasure({ visible, expanded }: { visible: boolean; expanded?: boolean }) {
  const map = useMap()
  useEffect(() => { if (visible) map.invalidateSize() }, [map, visible, expanded])
  return null
}

export default function SpotMap({ spots, center, zoom = 8, selectedId, onSelect, popup = true, controls = true, visible = true, onMapClick, pin, onMove, highlightId, onHover, reveal, loading, expanded, onToggleExpand }: SpotMapProps) {
  const { theme } = useTheme()
  const [longitude, setLongitude] = useState(center[1])
  const [layer, setLayer] = useState<'skyglow' | 'bortle'>('skyglow')
  const [skyglow, setSkyglow] = useState(true)
  const [map, setMap] = useState<L.Map | null>(null)
  const [group, setGroup] = useState<ClusterGroup | null>(null)
  // Each pin's Leaflet marker by Spot id, for LiftCluster. One stable ref callback per id, so a hover does not re-run 6,000 refs.
  const markers = useRef(new Map<string, L.Marker>())
  const refs = useRef(new Map<string, (m: L.Marker | null) => void>())
  // When the results change, every pin or cluster that disappears from the map fades out where it stood, so Spots
  // leave as smoothly as they arrive. Leaflet removes them after this commit; two frames later the clusters have settled.
  useLayoutEffect(() => {
    const pane = map?.getPane('markerPane')
    if (!pane) return
    const before = [...pane.children] as HTMLElement[]
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        for (const el of before) {
          if (el.isConnected || el.classList.contains('is-ghost')) continue
          const ghost = el.cloneNode(true) as HTMLElement
          ghost.classList.add('is-ghost')
          pane.appendChild(ghost)
          setTimeout(() => ghost.remove(), LEAVE_MS)
        }
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [map, spots])
  // A pin's position must stay the same array between renders: react-leaflet calls setLatLng on any new one, and the
  // cluster group answers a move by taking the pin out and putting it back (every pin, on every hover, replaying its
  // grow-in animation). A new array is made only when the pin really moves to another copy of the world.
  const positions = useRef(new Map<string, [number, number]>())
  const positionOf = (s: SpotSummary) => {
    const lng = nearestLongitude(s.lng, longitude)
    const known = positions.current.get(s.id)
    if (known && known[0] === s.lat && known[1] === lng) return known
    const next: [number, number] = [s.lat, lng]
    positions.current.set(s.id, next)
    return next
  }
  // A pin grows in once, when it first appears. Its wrapper is kept when Leaflet swaps its look (hover, select), but the
  // inner pin is replaced, which would replay the animation; marking the wrapper as settled stops that.
  useEffect(() => {
    const pane = map?.getPane('markerPane')
    if (!pane) return
    const settle = (e: AnimationEvent) => { if (e.animationName === 'pin-in') (e.target as HTMLElement).parentElement?.setAttribute('data-settled', '') }
    pane.addEventListener('animationend', settle)
    return () => pane.removeEventListener('animationend', settle)
  }, [map])
  const markerRef = (id: string) => {
    let ref = refs.current.get(id)
    if (!ref) {
      ref = (m) => { if (m) markers.current.set(id, m); else markers.current.delete(id) }
      refs.current.set(id, ref)
    }
    return ref
  }
  return (
    <div className="map">
      <MapContainer ref={setMap} center={center} zoom={zoom} minZoom={4} zoomControl={false} scrollWheelZoom={controls || !!onMapClick}>
        <TrackLongitude onChange={setLongitude} />
        <Recenter center={center} zoom={zoom} onMove={onMove} reveal={reveal} />
        <Remeasure visible={visible} expanded={expanded} />
        <ClearOnMapClick onSelect={onSelect} />
        {onMapClick && <ZoomControl position="topright" />}
        {onMapClick && <ClickToPick onMapClick={onMapClick} />}
        <YouAreHere longitude={longitude} />
        {pin && <Marker position={[pin[0], nearestLongitude(pin[1], longitude)]} icon={dropIcon} interactive={false} />}
        <TileLayer
          key={theme}
          url={BASEMAP.url(theme)}
          subdomains="abcd"
          attribution={BASEMAP.attribution}
        />
        {skyglow && layer === 'skyglow' && (
          <TileLayer
            url={SKYGLOW}
            {...modeledZenithSkyglow.leafletOptions}
            opacity={theme === 'dark' ? 0.45 : 0.35} // light enough to read the base map through it
            zIndex={2} // above the base map, which is re-added on a theme switch
            attribution='Skyglow &copy; <a href="https://djlorenz.github.io/astronomy/lp/">David Lorenz</a>'
          />
        )}
        {skyglow && layer === 'bortle' && estimatedBortle.images.map(image => {
          const [[south, west], [north, east]] = image.bounds
          const mid = (west + east) / 2
          const shift = nearestLongitude(mid, longitude) - mid
          return <ImageOverlay key={image.file} url={rasterUrls['../../../skywindow-map/data/' + image.file]}
            bounds={[[south, west + shift], [north, east + shift]]} opacity={0.74}
            attribution="Estimated Bortle: David Lorenz / EOG VIIRS · ClearDarkSky" />
        })}
        {onMapClick ? spots.map((s) => <Marker key={s.id} position={[s.lat, nearestLongitude(s.lng, longitude)]} icon={dotIcon} interactive={false} />) : (
        <MarkerClusterGroup ref={setGroup as never} chunkedLoading iconCreateFunction={clusterIcon} maxClusterRadius={40}>
          {spots.map((s) => (
            <Marker
              key={s.id}
              ref={markerRef(s.id)}
              position={positionOf(s)}
              icon={pinIcon(s, s.id === selectedId, s.id === highlightId)}
              zIndexOffset={s.id === highlightId ? 2000 : s.id === selectedId ? 1000 : 0}
              eventHandlers={{ click: () => onSelect?.(s.id), mouseover: () => onHover?.(s.id), mouseout: () => onHover?.(null) }}
            >
              {popup && (
                <Popup closeButton={false}>
                  <PopupPeek spot={s} onSelect={onSelect} />
                </Popup>
              )}
            </Marker>
          ))}
        </MarkerClusterGroup>
        )}
        {!onMapClick && highlightId && <LiftCluster group={group} marker={markers.current.get(highlightId)} />}
      </MapContainer>
      {loading && <div className="map-loading" role="progressbar" aria-label="Loading spots" />}
      {controls && (
        <>
          <div className="map-ctl map-btns">
            {onToggleExpand && (
              <button className="round-btn" aria-label={expanded ? 'Show list' : 'Expand map'} onClick={onToggleExpand}>
                {expanded ? <List size={18} /> : <Expand size={18} />}
              </button>
            )}
            <button className="round-btn map-zoom" aria-label="Zoom in" onClick={() => map?.zoomIn()}><ZoomIn size={20} /></button>
            <button className="round-btn map-zoom" aria-label="Zoom out" onClick={() => map?.zoomOut()}><ZoomOut size={20} /></button>
          </div>
          <button className="map-ctl skyglow-btn" aria-pressed={skyglow} onClick={() => setSkyglow((v) => !v)}>
            <Layers size={18} /> Light pollution <span className="switch" aria-hidden="true" />
          </button>
          {skyglow && (
            <div className="map-ctl legend">
              <select aria-label="Light pollution layer" value={layer} onChange={e => setLayer(e.target.value === 'bortle' ? 'bortle' : 'skyglow')}>
                <option value="skyglow">Modeled skyglow</option>
                <option value="bortle">Estimated Bortle class</option>
              </select>
              {layer === 'skyglow' ? <><i /><span><span>Darker</span><span>Brighter</span></span></> :
                <div className="bortle-scale" aria-label="Estimated Bortle classes">
                  {estimatedBortle.bands.map((band, index) => <b key={band} style={{ borderColor: estimatedBortle.colors[index] }}>{band}</b>)}
                </div>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
