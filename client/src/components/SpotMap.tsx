import { useEffect, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import type { SpotSummary } from '../api'
import { useTheme } from '../state/theme'
import SpotPeek from './SpotPeek'
import { Layers } from './Icons'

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
}

// Lorenz 2025 atlas tiles, settings from skywindow-map/data/layers.json (modeledZenithSkyglow).
const SKYGLOW = 'https://djlorenz.github.io/astronomy/image_tiles/tiles2025/tile_{z}_{x}_{y}.png'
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

const pinIcon = (s: SpotSummary, selected: boolean) =>
  L.divIcon({
    className: 'pin-wrap',
    html: `<div class="pin${selected ? ' is-selected' : ''}">B${s.estimatedBortle}</div>`,
    iconSize: [52, 28],
    iconAnchor: [26, 14],
  })

const clusterIcon = (cluster: { getChildCount(): number }) =>
  L.divIcon({ className: 'pin-wrap', html: `<div class="cluster">${cluster.getChildCount()}</div>`, iconSize: [40, 40] })

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap()
  useEffect(() => { map.setView(center, zoom) }, [map, center[0], center[1], zoom]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** Clicking empty map closes the popup, so it also clears the selection. (A popup `remove` event would fire when the pin's icon is swapped on select.) */
function ClearOnMapClick({ onSelect }: { onSelect?: (id: string | null) => void }) {
  useMapEvents({ click: () => onSelect?.(null) })
  return null
}

function PopupPeek({ spot, onSelect }: { spot: SpotSummary; onSelect?: (id: string | null) => void }) {
  const map = useMap()
  return <SpotPeek spot={spot} onClose={() => { map.closePopup(); onSelect?.(null) }} />
}

function Remeasure({ visible }: { visible: boolean }) {
  const map = useMap()
  useEffect(() => { if (visible) map.invalidateSize() }, [map, visible])
  return null
}

export default function SpotMap({ spots, center, zoom = 8, selectedId, onSelect, popup = true, controls = true, visible = true }: SpotMapProps) {
  const { theme } = useTheme()
  const [skyglow, setSkyglow] = useState(true)
  return (
    <div className="map">
      <MapContainer center={center} zoom={zoom} minZoom={4} zoomControl={false} scrollWheelZoom={controls}>
        <Recenter center={center} zoom={zoom} />
        <Remeasure visible={visible} />
        <ClearOnMapClick onSelect={onSelect} />
        {controls && <ZoomControl position="topright" />}
        <TileLayer
          key={theme}
          url={BASEMAP.url(theme)}
          subdomains="abcd"
          attribution={BASEMAP.attribution}
        />
        {skyglow && (
          <TileLayer
            url={SKYGLOW}
            tileSize={1024}
            zoomOffset={-2}
            minZoom={2}
            maxNativeZoom={8}
            opacity={0.67}
            zIndex={2} // above the base map, which is re-added on a theme switch
            attribution='Skyglow &copy; <a href="https://djlorenz.github.io/astronomy/lp/">David Lorenz</a>'
          />
        )}
        <MarkerClusterGroup chunkedLoading iconCreateFunction={clusterIcon} maxClusterRadius={40}>
          {spots.map((s) => (
            <Marker
              key={s.id}
              position={[s.lat, s.lng]}
              icon={pinIcon(s, s.id === selectedId)}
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
      </MapContainer>
      {controls && (
        <>
          <button className="map-ctl skyglow-btn" aria-pressed={skyglow} onClick={() => setSkyglow((v) => !v)}>
            <Layers size={18} /> Light pollution <span className="switch" aria-hidden="true" />
          </button>
          {skyglow && (
            <div className="map-ctl legend">
              Modeled skyglow
              <i />
              <span><span>Darker</span><span>Brighter</span></span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
