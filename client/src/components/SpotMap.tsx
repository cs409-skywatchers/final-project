import { useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import { useEffect } from 'react'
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
}

// Lorenz 2025 atlas tiles, settings from skywindow-map/data/layers.json (modeledZenithSkyglow).
const SKYGLOW = 'https://djlorenz.github.io/astronomy/image_tiles/tiles2025/tile_{z}_{x}_{y}.png'
const BASEMAP = { light: 'light_all', dark: 'dark_all' }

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
  useEffect(() => { map.setView(center, zoom) }, [map, center, zoom])
  return null
}

export default function SpotMap({ spots, center, zoom = 8, selectedId, onSelect, popup = true, controls = true }: SpotMapProps) {
  const { theme } = useTheme()
  const [skyglow, setSkyglow] = useState(false)
  return (
    <div className="map">
      <MapContainer center={center} zoom={zoom} minZoom={4} zoomControl={false} scrollWheelZoom={controls}>
        <Recenter center={center} zoom={zoom} />
        {controls && <ZoomControl position="topright" />}
        <TileLayer
          key={theme}
          url={`https://{s}.basemaps.cartocdn.com/${BASEMAP[theme]}/{z}/{x}/{y}{r}.png`}
          subdomains="abcd"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        {skyglow && (
          <TileLayer
            url={SKYGLOW}
            tileSize={1024}
            zoomOffset={-2}
            minZoom={2}
            maxNativeZoom={8}
            opacity={0.67}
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
                <Popup eventHandlers={{ remove: () => onSelect?.(null) }}>
                  <SpotPeek spot={s} />
                </Popup>
              )}
            </Marker>
          ))}
        </MarkerClusterGroup>
      </MapContainer>
      {controls && (
        <>
          <button className="map-ctl skyglow-btn" aria-pressed={skyglow} onClick={() => setSkyglow((v) => !v)}>
            <Layers size={18} /> Skyglow layer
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
