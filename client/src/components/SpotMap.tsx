import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { ImageOverlay, MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import type { SpotSummary } from '../api'
import { useTheme } from '../state/theme'
import { Expand, Layers, List } from './Icons'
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
  /** The Spot whose pin is dark and in front: the card the pointer is on. */
  highlightId?: string | null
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
const pinIcon = (s: SpotSummary, selected: boolean) => {
  const key = `${s.estimatedBortle}${selected}`
  if (!pinIcons.has(key)) {
    pinIcons.set(key, L.divIcon({
      className: 'pin-wrap',
      html: `<div class="pin${selected ? ' is-selected' : ''}">B${s.estimatedBortle}</div>`,
      iconSize: [52, 28],
      iconAnchor: [26, 14],
    }))
  }
  return pinIcons.get(key)!
}

const clusterIcon = (cluster: { getChildCount(): number }) =>
  L.divIcon({ className: 'pin-wrap', html: `<div class="cluster">${cluster.getChildCount()}</div>`, iconSize: [40, 40] })

/** Puts the map on the start point, and reports moves a person makes (a move begun by setView is not one). */
function Recenter({ center, zoom, onMove }: { center: [number, number]; zoom: number; onMove?: (bounds: Bounds) => void }) {
  const map = useMap()
  const programmatic = useRef(false)
  const byPerson = useRef(false)
  useMapEvents({
    movestart: () => { byPerson.current = !programmatic.current },
    moveend: () => {
      if (!byPerson.current) return
      byPerson.current = false
      const b = map.getBounds()
      onMove?.({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
    },
  })
  useEffect(() => {
    programmatic.current = true
    map.setView(center, zoom, { animate: false }) // no animation, so its events all fire inside this call
    programmatic.current = false
  }, [map, center[0], center[1], zoom]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function ClickToPick({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.wrap().lng) })
  return null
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

function Remeasure({ visible, expanded }: { visible: boolean; expanded?: boolean }) {
  const map = useMap()
  useEffect(() => { if (visible) map.invalidateSize() }, [map, visible, expanded])
  return null
}

export default function SpotMap({ spots, center, zoom = 8, selectedId, onSelect, popup = true, controls = true, visible = true, onMapClick, pin, onMove, highlightId, expanded, onToggleExpand }: SpotMapProps) {
  const { theme } = useTheme()
  const [longitude, setLongitude] = useState(center[1])
  const [layer, setLayer] = useState<'skyglow' | 'bortle'>('skyglow')
  const [skyglow, setSkyglow] = useState(true)
  const [map, setMap] = useState<L.Map | null>(null)
  return (
    <div className="map">
      <MapContainer ref={setMap} center={center} zoom={zoom} minZoom={4} zoomControl={false} scrollWheelZoom={controls || !!onMapClick}>
        <TrackLongitude onChange={setLongitude} />
        <Recenter center={center} zoom={zoom} onMove={onMove} />
        <Remeasure visible={visible} expanded={expanded} />
        <ClearOnMapClick onSelect={onSelect} />
        {onMapClick && <ZoomControl position="topright" />}
        {onMapClick && <ClickToPick onMapClick={onMapClick} />}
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
        <MarkerClusterGroup chunkedLoading iconCreateFunction={clusterIcon} maxClusterRadius={40}>
          {spots.map((s) => (
            <Marker
              key={s.id}
              position={[s.lat, nearestLongitude(s.lng, longitude)]}
              icon={pinIcon(s, s.id === selectedId || s.id === highlightId)}
              zIndexOffset={s.id === selectedId || s.id === highlightId ? 1000 : 0}
              eventHandlers={{ click: () => onSelect?.(s.id) }}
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
      </MapContainer>
      {controls && (
        <>
          <div className="map-ctl map-btns">
            {onToggleExpand && (
              <button className="round-btn" aria-label={expanded ? 'Show list' : 'Expand map'} onClick={onToggleExpand}>
                {expanded ? <List size={18} /> : <Expand size={18} />}
              </button>
            )}
            <button className="round-btn map-zoom" aria-label="Zoom in" onClick={() => map?.zoomIn()}>+</button>
            <button className="round-btn map-zoom" aria-label="Zoom out" onClick={() => map?.zoomOut()}>−</button>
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
